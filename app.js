(function () {
  "use strict";

  const DATA = window.PERADI_EVENT_DATA;
  if (!DATA) return;

  const qs = (sel, root = document) => root.querySelector(sel);
  const qsa = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  // ---------- Toast helper ----------
  let toastTimer = null;
  function showToast(msg) {
    const el = qs("#toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("is-visible"), 2800);
  }

  // ---------- Guest personalization from URL ----------
  function parseGuestFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const rawName = (
      params.get("to") ||
      params.get("kepada") ||
      params.get("nama") ||
      ""
    ).trim();
    const rawInst = (
      params.get("instansi") ||
      params.get("jabatan") ||
      params.get("org") ||
      ""
    ).trim();

    return {
      isPersonalized: Boolean(rawName),
      name: rawName || DATA.defaultGuest.name,
      institution: rawInst || "",
      autoOpen: params.get("open") === "1"
    };
  }

  function hashCode(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function buildPassCode(name) {
    const code = hashCode((name || "TAMU") + "|PERADI-DIY-2026")
      .toString(36)
      .toUpperCase()
      .padStart(6, "0")
      .slice(0, 6);
    return `PRD26-${code}`;
  }

  // Deterministic, crisp decorative E-Pass QR matrix (21x21 with authentic finder squares)
  function renderPassQr(container, seedText) {
    if (!container) return;
    const size = 21;
    let seed = hashCode(seedText || "PERADI-2026") || 1337;
    const nextBit = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return (seed >>> 29) & 1;
    };

    const grid = Array.from({ length: size }, () => Array(size).fill(0));
    const drawFinder = (ox, oy) => {
      for (let y = 0; y < 7; y++) {
        for (let x = 0; x < 7; x++) {
          const border = x === 0 || x === 6 || y === 0 || y === 6;
          const core = x >= 2 && x <= 4 && y >= 2 && y <= 4;
          grid[oy + y][ox + x] = border || core ? 1 : 0;
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(size - 7, 0);
    drawFinder(0, size - 7);

    const isReserved = (x, y) => {
      if (x < 8 && y < 8) return true;
      if (x >= size - 8 && y < 8) return true;
      if (x < 8 && y >= size - 8) return true;
      if (x === 6 || y === 6) return true;
      return false;
    };

    for (let i = 8; i < size - 8; i++) {
      grid[6][i] = i % 2 === 0 ? 1 : 0;
      grid[i][6] = i % 2 === 0 ? 1 : 0;
    }

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (!isReserved(x, y)) {
          grid[y][x] = nextBit();
        }
      }
    }

    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", `0 0 ${size} ${size}`);
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", `Kode Registrasi ${seedText}`);

    const bg = document.createElementNS(ns, "rect");
    bg.setAttribute("width", String(size));
    bg.setAttribute("height", String(size));
    bg.setAttribute("fill", "#ffffff");
    svg.appendChild(bg);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (grid[y][x]) {
          const r = document.createElementNS(ns, "rect");
          r.setAttribute("x", String(x));
          r.setAttribute("y", String(y));
          r.setAttribute("width", "1");
          r.setAttribute("height", "1");
          r.setAttribute("fill", "#0c1f40");
          svg.appendChild(r);
        }
      }
    }
    container.replaceChildren(svg);
  }

  function applyGuestPersonalization(guest) {
    const coverName = qs("#coverGuestName");
    const coverInst = qs("#coverGuestInst");
    const letterName = qs("#letterGuestName");
    const letterInst = qs("#letterGuestInst");
    const passName = qs("#passGuestName");
    const passInst = qs("#passGuestInst");
    const passCodeEl = qs("#passCode");

    if (coverName) coverName.textContent = guest.name;
    if (coverInst) {
      coverInst.textContent = guest.institution;
      coverInst.hidden = !guest.institution;
    }

    if (letterName) letterName.textContent = guest.name;
    if (letterInst) {
      const subText = guest.institution || (!guest.isPersonalized ? DATA.event.letter.defaultSubtitle : "");
      letterInst.textContent = subText;
      letterInst.hidden = !subText;
    }

    if (passName) passName.textContent = guest.name;
    if (passInst) {
      passInst.textContent = guest.institution || "Pelantikan DPD PERADI Profesional Se-DIY & Wonogiri";
    }

    const code = buildPassCode(guest.name);
    if (passCodeEl) passCodeEl.textContent = code;
    renderPassQr(qs("#vipQrBox"), `${code}|${guest.name}`);

    if (guest.isPersonalized) {
      const rsvpName = qs("#rsvpName");
      const rsvpInst = qs("#rsvpInst");
      if (rsvpName && !rsvpName.value) rsvpName.value = guest.name;
      if (rsvpInst && guest.institution && !rsvpInst.value) rsvpInst.value = guest.institution;
    }
  }

  // ---------- Render dynamic sections from DATA ----------
  function renderDpdChips() {
    const wrap = qs("#dpdChipRow");
    if (!wrap) return;
    wrap.replaceChildren(
      ...DATA.event.dpdList.map((label) => {
        const span = document.createElement("span");
        span.className = "dpd-chip";
        span.textContent = label;
        return span;
      })
    );
  }

  function createLeaderCard(person, badgeText) {
    const card = document.createElement("article");
    card.className = "leader-card" + (person.featured ? " is-featured" : "");

    const ring = document.createElement("div");
    ring.className = "portrait-ring";
    const img = document.createElement("img");
    img.src = person.photo;
    img.alt = person.name;
    img.loading = "lazy";
    img.width = 180;
    img.height = 180;
    ring.appendChild(img);

    const badge = document.createElement("span");
    badge.className = "leader-badge";
    badge.textContent = badgeText;

    const h4 = document.createElement("h4");
    h4.className = "leader-name";
    h4.textContent = person.name;

    const p = document.createElement("p");
    p.className = "leader-role";
    p.textContent = person.role;

    card.append(ring, badge, h4, p);
    return card;
  }

  function renderLeadership() {
    const dpnWrap = qs("#gridDpn");
    const dpdWrap = qs("#gridDpd");
    const panitiaWrap = qs("#gridPanitia");

    if (dpnWrap) {
      dpnWrap.replaceChildren(
        ...DATA.leadership.dpn.map((p) => createLeaderCard(p, p.tier))
      );
    }
    if (dpdWrap) {
      dpdWrap.replaceChildren(
        ...DATA.leadership.dpd.map((p) => createLeaderCard(p, p.region))
      );
    }
    if (panitiaWrap) {
      panitiaWrap.replaceChildren(
        ...DATA.leadership.panitia.map((p) => createLeaderCard(p, p.tier))
      );
    }

    const tabs = qsa(".leader-tab");
    const groups = qsa(".leader-group");
    tabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        const filter = tab.dataset.filter;
        tabs.forEach((t) => {
          const active = t === tab;
          t.classList.toggle("is-active", active);
          t.setAttribute("aria-selected", active ? "true" : "false");
        });
        groups.forEach((g) => {
          const show = filter === "all" || g.dataset.group === filter;
          g.classList.toggle("is-hidden", !show);
        });
      });
    });
  }

  // ---------- Countdown ----------
  function initCountdown() {
    const target = new Date(DATA.event.dateIsoStart).getTime();
    const dEl = qs("#cdDays");
    const hEl = qs("#cdHours");
    const mEl = qs("#cdMins");
    const sEl = qs("#cdSecs");
    const lblEl = qs("#countdownLabel");
    if (!dEl) return;

    const pad = (n) => String(Math.max(0, Math.floor(n))).padStart(2, "0");

    const tick = () => {
      const diff = target - Date.now();
      if (diff <= 0) {
        dEl.textContent = "00";
        hEl.textContent = "00";
        mEl.textContent = "00";
        sEl.textContent = "00";
        if (lblEl) lblEl.textContent = "Hari Pelaksanaan Pelantikan";
        return;
      }
      const days = Math.floor(diff / 86400000);
      const hours = Math.floor((diff % 86400000) / 3600000);
      const mins = Math.floor((diff % 3600000) / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      dEl.textContent = String(days).padStart(2, "0");
      hEl.textContent = pad(hours);
      mEl.textContent = pad(mins);
      sEl.textContent = pad(secs);
    };

    tick();
    setInterval(tick, 1000);
  }

  // ---------- Calendar Export (Google Calendar) ----------
  function initCalendarButtons() {
    const btnGcal = qs("#btnGoogleCal");

    if (btnGcal) {
      const title = encodeURIComponent(
        "Pelantikan Pengurus DPD PERADI PROFESIONAL Se-DIY & Wonogiri (Masa Bakti 2026–2031)"
      );
      const details = encodeURIComponent(
        "Undangan Resmi Pelantikan Pengurus Dewan Pimpinan Daerah PERADI PROFESIONAL Se-DIY dan Kab. Wonogiri Masa Bakti 2026–2031.\nMotto: Bermutu, Beretika dan Berkarakter."
      );
      const location = encodeURIComponent(
        `${DATA.event.venueName}, ${DATA.event.venueAddress}`
      );
      // 18 Des 2026 18:30-21:30 WIB (UTC+7) = 11:30-14:30 UTC
      btnGcal.href = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=20261218T113000Z/20261218T143000Z&details=${details}&location=${location}`;
    }
  }

  // ---------- Copy helpers ----------
  async function copyText(text, okMsg) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      }
      showToast(okMsg);
    } catch (_) {
      showToast("Gagal menyalin otomatis. Silakan salin manual.");
    }
  }

  // ---------- Ceremonial Backsound Audio Controller ----------
  function createAudioController() {
    const audio = qs("#bgmAudio");
    const btn = qs("#btnAudioToggle");
    const label = qs("#audioLabel");
    if (!audio || !btn) {
      return { startFromGesture: () => {} };
    }

    const TARGET_VOL = 0.55;
    let fadeTimer = null;
    let wasPlayingBeforeHide = false;

    const syncUi = (playing) => {
      btn.classList.toggle("is-playing", playing);
      btn.setAttribute("aria-pressed", playing ? "true" : "false");
      btn.setAttribute(
        "aria-label",
        playing ? "Jeda Mars PERADI Profesional" : "Putar Mars PERADI Profesional"
      );
      if (label) label.textContent = playing ? "Mars Aktif" : "Putar Mars";
    };

    const fadeVolume = (toVol, durationMs, onDone) => {
      clearInterval(fadeTimer);
      const fromVol = audio.volume;
      const steps = 16;
      const stepMs = Math.max(20, Math.round(durationMs / steps));
      let i = 0;
      fadeTimer = setInterval(() => {
        i++;
        const next = fromVol + ((toVol - fromVol) * i) / steps;
        audio.volume = Math.max(0, Math.min(1, next));
        if (i >= steps) {
          clearInterval(fadeTimer);
          if (onDone) onDone();
        }
      }, stepMs);
    };

    const playSmooth = async () => {
      try {
        clearInterval(fadeTimer);
        audio.volume = 0.02;
        await audio.play();
        syncUi(true);
        fadeVolume(TARGET_VOL, 1300);
        return true;
      } catch (_) {
        syncUi(false);
        return false;
      }
    };

    const pauseSmooth = () => {
      fadeVolume(0, 320, () => {
        audio.pause();
        syncUi(false);
      });
    };

    btn.addEventListener("click", async () => {
      if (audio.paused) {
        const ok = await playSmooth();
        if (ok) showToast("Mars PERADI Profesional diputar.");
        else showToast("Browser menahan audio. Ketuk lagi untuk memutar.");
      } else {
        pauseSmooth();
        showToast("Mars PERADI Profesional dijeda.");
      }
    });

    audio.addEventListener("pause", () => syncUi(false));
    audio.addEventListener("play", () => syncUi(true));

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        wasPlayingBeforeHide = !audio.paused;
        if (wasPlayingBeforeHide) audio.pause();
      } else if (wasPlayingBeforeHide) {
        wasPlayingBeforeHide = false;
        playSmooth();
      }
    });

    syncUi(false);
    return { startFromGesture: playSmooth };
  }

  // ---------- Cover opening ----------
  function initCover(autoOpen, audioCtrl) {
    const cover = qs("#vipCover");
    const btnOpen = qs("#btnOpenVip");
    const openCover = () => {
      if (!cover) return;
      if (document.activeElement && cover.contains(document.activeElement)) {
        document.activeElement.blur();
      }
      cover.classList.add("is-opened");
      cover.inert = true;
      document.body.classList.remove("cover-locked");
      if (audioCtrl) audioCtrl.startFromGesture();
      setTimeout(() => {
        cover.setAttribute("aria-hidden", "true");
      }, 750);
    };

    if (autoOpen) {
      if (cover) {
        cover.classList.add("is-opened");
        cover.inert = true;
        cover.setAttribute("aria-hidden", "true");
      }
      document.body.classList.remove("cover-locked");
      return;
    }

    if (btnOpen) {
      btnOpen.addEventListener("click", openCover);
    }
  }

  // ---------- Poster Lightbox ----------
  function initLightbox() {
    const modal = qs("#posterLightbox");
    const btnOpen = qs("#btnOpenPoster");
    const btnClose = qs("#btnCloseLightbox");
    if (!modal) return;

    const open = () => {
      modal.classList.add("is-open");
      modal.setAttribute("aria-hidden", "false");
    };
    const close = () => {
      modal.classList.remove("is-open");
      modal.setAttribute("aria-hidden", "true");
    };

    if (btnOpen) btnOpen.addEventListener("click", open);
    if (btnClose) btnClose.addEventListener("click", close);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) close();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && modal.classList.contains("is-open")) close();
    });
  }

  // ---------- RSVP & Local Wishes ----------
  const STORAGE_KEY = "peradi_diy_vip_rsvp_2026_v1";

  function loadRsvps() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveRsvps(list) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, 30)));
    } catch (_) {}
  }

  function renderWishes() {
    const listEl = qs("#wishesList");
    if (!listEl) return;
    const entries = loadRsvps();
    if (!entries.length) {
      const empty = document.createElement("div");
      empty.className = "wish-empty";
      empty.textContent = "Belum ada konfirmasi yang tercatat di perangkat ini.";
      listEl.replaceChildren(empty);
      return;
    }

    listEl.replaceChildren(
      ...entries.map((item) => {
        const card = document.createElement("div");
        card.className = "wish-card";

        const head = document.createElement("div");
        head.className = "wish-card-head";

        const name = document.createElement("strong");
        name.textContent = item.institution
          ? `${item.name} · ${item.institution}`
          : item.name;

        const tag = document.createElement("span");
        tag.className = "wish-status-tag";
        tag.textContent =
          item.status === "Hadir"
            ? `Hadir (${item.pax})`
            : item.status;

        head.append(name, tag);

        const body = document.createElement("p");
        body.textContent =
          item.note || "Terima kasih atas undangannya. Selamat & sukses atas pelantikan pengurus.";

        card.append(head, body);
        return card;
      })
    );
  }

  function initRsvpForm() {
    const form = qs("#rsvpForm");
    const receipt = qs("#rsvpReceipt");
    const statusInputs = qsa('input[name="rsvpStatus"]');
    const paxWrap = qs("#paxField");

    const syncPaxVisibility = () => {
      const checked = qs('input[name="rsvpStatus"]:checked');
      if (paxWrap && checked) {
        paxWrap.hidden = checked.value === "Berhalangan";
      }
    };
    statusInputs.forEach((inp) => inp.addEventListener("change", syncPaxVisibility));
    syncPaxVisibility();

    if (form) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const name = (qs("#rsvpName")?.value || "").trim();
        const institution = (qs("#rsvpInst")?.value || "").trim();
        const status = qs('input[name="rsvpStatus"]:checked')?.value || "Hadir";
        const pax = qs("#rsvpPax")?.value || "1 Orang";
        const note = (qs("#rsvpNote")?.value || "").trim();

        if (!name) {
          showToast("Mohon isi nama lengkap Bapak/Ibu.");
          qs("#rsvpName")?.focus();
          return;
        }

        const entry = {
          name,
          institution,
          status,
          pax,
          note,
          ts: new Date().toISOString()
        };

        const list = loadRsvps();
        list.unshift(entry);
        saveRsvps(list);
        renderWishes();

        // Update VIP E-Pass live to match RSVP name if guest typed it
        applyGuestPersonalization({
          isPersonalized: false,
          name,
          institution,
          autoOpen: true
        });

        if (receipt) {
          receipt.textContent = `Terima kasih, ${name}. Konfirmasi kehadiran (${status}${status === "Hadir" ? ` · ${pax}` : ""}) telah tercatat.`;
          receipt.classList.add("is-visible");
        }
        showToast("Konfirmasi kehadiran tercatat.");
        if (qs("#rsvpNote")) qs("#rsvpNote").value = "";
      });
    }

    renderWishes();
  }

  // ---------- Scroll Reveal & Active Nav ----------
  function initScrollEffects() {
    const revealEls = qsa(".reveal");
    if ("IntersectionObserver" in window) {
      const revObs = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-in");
              revObs.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.1 }
      );
      revealEls.forEach((el) => revObs.observe(el));

      const sections = qsa("section[data-nav]");
      const navLinks = qsa(".nav-links a, .mobile-dock a");
      const navObs = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              const id = entry.target.getAttribute("id");
              navLinks.forEach((a) => {
                a.classList.toggle("is-active", a.getAttribute("href") === `#${id}`);
              });
            }
          });
        },
        { rootMargin: "-35% 0px -55% 0px" }
      );
      sections.forEach((sec) => navObs.observe(sec));
    } else {
      revealEls.forEach((el) => el.classList.add("is-in"));
    }
  }

  // ---------- Boot ----------
  document.addEventListener("DOMContentLoaded", () => {
    const guest = parseGuestFromUrl();
    renderDpdChips();
    renderLeadership();
    applyGuestPersonalization(guest);
    const audioCtrl = createAudioController();
    initCover(guest.autoOpen, audioCtrl);
    initCountdown();
    initCalendarButtons();
    initLightbox();
    initRsvpForm();
    initScrollEffects();

    const btnCopyAddr = qs("#btnCopyAddress");
    if (btnCopyAddr) {
      btnCopyAddr.addEventListener("click", () => {
        copyText(
          `${DATA.event.venueName}, ${DATA.event.venueAddress}`,
          "Alamat Royal Ambarrukmo Yogyakarta disalin."
        );
      });
    }

    const btnPrintPass = qs("#btnPrintPass");
    if (btnPrintPass) {
      btnPrintPass.addEventListener("click", () => {
        window.print();
      });
    }
  });
})();
