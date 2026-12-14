(() => {
  'use strict';

  const events = window.__PdfEvents;
  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;
  const Lenis = window.Lenis;

  const preloaderEl = document.getElementById('app-preloader');
  const preloaderCounter = document.getElementById('preloader-counter');
  const preloaderBar = document.getElementById('preloader-bar-fill');
  const curtainEl = document.getElementById('screen-curtain');
  const curtainLabel = document.getElementById('curtain-label');
  const toastStack = document.getElementById('motion-toast-stack');
  const mobileLauncherDock = document.getElementById('mobile-launcher-dock');
  const mobileWsDock = document.getElementById('mobile-ws-dock');

  const prefersReducedMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let lenis = null;
  let tickerFn = null;
  let isTransitioning = false;
  let currentScreen = 'home';

  const SCREEN_TITLES = {
    home: 'ESTUDIO DOCUMENTAL',
    anexos: 'ANEXOS PDF',
    unir: 'UNIR PDF',
    editor: 'EDITOR VECTORIAL',
    foliar: 'FOLIADOR JUDICIAL',
  };

  const WORKSPACE_ROOTS = {
    anexos: 'workspace',
    unir: 'merge-workspace',
    editor: 'editor-workspace',
    foliar: 'foliador-workspace',
  };

  const MOBILE_PANES_CONFIG = {
    anexos: {
      defaultPane: 'left',
      backBtnId: 'back-to-home-btn',
      tabs: [
        { id: 'left', label: 'Archivos' },
        { id: 'center', label: 'Vista' },
        { id: 'right', label: 'Índice' },
      ],
    },
    unir: {
      defaultPane: 'main',
      backBtnId: 'merge-back-btn',
      tabs: [
        { id: 'main', label: 'Archivos' },
        { id: 'sidebar', label: 'Resumen' },
      ],
    },
    editor: {
      defaultPane: 'stage',
      backBtnId: 'editor-back-btn',
      tabs: [
        { id: 'thumbs', label: 'Páginas' },
        { id: 'stage', label: 'Lienzo' },
        { id: 'sidebar', label: 'Inspector' },
      ],
    },
    foliar: {
      defaultPane: 'left',
      backBtnId: 'foliar-back-btn',
      tabs: [
        { id: 'left', label: 'Archivos' },
        { id: 'center', label: 'Vista' },
        { id: 'right', label: 'Ajustes' },
      ],
    },
  };

  const activeMobilePanes = {
    anexos: 'left',
    unir: 'main',
    editor: 'stage',
    foliar: 'left',
  };

  function isMobileViewport() {
    return window.matchMedia && window.matchMedia('(max-width: 900px)').matches;
  }

  function prepareSvgStroke(el) {
    if (!el || typeof el.getTotalLength !== 'function') return 0;
    try {
      const len = el.getTotalLength();
      el.style.strokeDasharray = `${len}`;
      el.style.strokeDashoffset = `${len}`;
      return len;
    } catch {
      return 0;
    }
  }

  function showToast(title, isError = false) {
    if (!toastStack || !title) return;
    const toast = document.createElement('div');
    toast.className = `motion-toast${isError ? ' is-error' : ''}`;
    const dot = document.createElement('span');
    dot.className = 'motion-toast-dot';
    dot.setAttribute('aria-hidden', 'true');
    const text = document.createElement('span');
    text.textContent = title;
    toast.appendChild(dot);
    toast.appendChild(text);
    toastStack.appendChild(toast);

    if (gsap && !prefersReducedMotion) {
      gsap.fromTo(
        toast,
        { opacity: 0, y: 18, scale: 0.94 },
        { opacity: 1, y: 0, scale: 1, duration: 0.34, ease: 'back.out(1.8)' }
      );
      window.setTimeout(() => {
        gsap.to(toast, {
          opacity: 0,
          y: -10,
          scale: 0.96,
          duration: 0.28,
          ease: 'power2.in',
          onComplete: () => toast.remove(),
        });
      }, 3200);
    } else {
      window.setTimeout(() => toast.remove(), 3200);
    }
  }

  function setMobileWorkspacePane(screenName, paneId, animate = true) {
    const cfg = MOBILE_PANES_CONFIG[screenName];
    const rootId = WORKSPACE_ROOTS[screenName];
    const rootEl = rootId ? document.getElementById(rootId) : null;
    if (!cfg || !rootEl) return;

    const targetPane = paneId || activeMobilePanes[screenName] || cfg.defaultPane;
    activeMobilePanes[screenName] = targetPane;
    rootEl.dataset.mobilePane = targetPane;

    if (mobileWsDock) {
      mobileWsDock.querySelectorAll('[data-ws-pane]').forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.wsPane === targetPane);
      });
    }

    if (animate && gsap && !prefersReducedMotion && isMobileViewport()) {
      const selMap = {
        left: '.panel-left',
        center: '.panel-center',
        right: '.panel-right',
        main: '.merge-main',
        sidebar: screenName === 'unir' ? '.merge-sidebar' : '.editor-sidebar',
        thumbs: '.editor-thumbs-panel',
        stage: '.editor-stage',
      };
      const paneEl = rootEl.querySelector(selMap[targetPane]);
      if (paneEl) {
        gsap.fromTo(
          paneEl,
          { opacity: 0.2, y: 10 },
          { opacity: 1, y: 0, duration: 0.24, ease: 'power2.out', clearProps: 'transform,opacity' }
        );
      }
    }

    if (targetPane === 'center' || targetPane === 'stage') {
      window.requestAnimationFrame(() => {
        window.dispatchEvent(new Event('resize'));
        if (screenName === 'foliar') {
          window.__FoliadorPdfApp?.onEnterScreen?.();
        }
      });
    }
  }

  function renderMobileWorkspaceDock(screenName) {
    if (!mobileWsDock) return;
    const cfg = MOBILE_PANES_CONFIG[screenName];
    if (!cfg) {
      mobileWsDock.hidden = true;
      mobileWsDock.innerHTML = '';
      return;
    }

    mobileWsDock.hidden = false;
    mobileWsDock.innerHTML = '';

    const homeBtn = document.createElement('button');
    homeBtn.type = 'button';
    homeBtn.className = 'mobile-dock-btn mobile-dock-home';
    homeBtn.innerHTML =
      '<svg class="icon-14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M8.75 3L4.75 7L8.75 11" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Inicio</span>';
    homeBtn.addEventListener('click', () => {
      document.getElementById(cfg.backBtnId)?.click();
    });
    mobileWsDock.appendChild(homeBtn);

    const activePane = activeMobilePanes[screenName] || cfg.defaultPane;
    cfg.tabs.forEach((tab) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mobile-dock-btn${tab.id === activePane ? ' is-active' : ''}`;
      btn.dataset.wsPane = tab.id;
      btn.textContent = tab.label;
      btn.addEventListener('click', () => setMobileWorkspacePane(screenName, tab.id, true));
      mobileWsDock.appendChild(btn);
    });

    setMobileWorkspacePane(screenName, activePane, false);
  }

  function updateBodyScrollMode(screenName) {
    currentScreen = screenName || 'home';
    const isHome = currentScreen === 'home';
    document.body.classList.toggle('is-workspace-active', !isHome);

    renderMobileWorkspaceDock(currentScreen);

    if (lenis) {
      if (isHome) {
        lenis.start();
        if (ScrollTrigger) {
          window.requestAnimationFrame(() => ScrollTrigger.refresh());
        }
      } else {
        lenis.stop();
      }
    }
  }

  function animateWorkspaceEntrance(screenName) {
    if (!gsap || prefersReducedMotion || screenName === 'home') return;

    const rootId = WORKSPACE_ROOTS[screenName];
    const rootEl = rootId ? document.getElementById(rootId) : null;
    if (!rootEl || rootEl.hidden) return;

    const targets = rootEl.querySelectorAll(
      ':scope > aside, :scope > main, :scope > section, :scope > header, .editor-body > aside, .editor-body > main'
    );
    if (!targets.length) return;

    gsap.fromTo(
      targets,
      { opacity: 0, y: 12 },
      {
        opacity: 1,
        y: 0,
        duration: 0.36,
        stagger: isMobileViewport() ? 0 : 0.05,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      }
    );
  }

  function animateHeroEntrance() {
    if (!gsap || prefersReducedMotion) return;

    const mobile = isMobileViewport();
    const tl = gsap.timeline({ defaults: { ease: 'power4.out' } });
    tl.fromTo(
      '.studio-nav',
      { y: -16, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.48, clearProps: 'transform' }
    )
      .fromTo(
        '.launcher-header .kinetic-line',
        { yPercent: 112, opacity: 0 },
        { yPercent: 0, opacity: 1, duration: mobile ? 0.68 : 0.85, stagger: 0.09, clearProps: 'transform' },
        '-=0.25'
      )
      .fromTo(
        '.hero-anim',
        { y: 18, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.55, stagger: 0.07, clearProps: 'transform' },
        '-=0.45'
      )
      .fromTo(
        '.polaroid-card',
        { y: 26, opacity: 0, scale: 0.97 },
        {
          y: 0,
          opacity: 1,
          scale: 1,
          duration: 0.58,
          stagger: mobile ? 0.055 : 0.075,
          ease: 'power3.out',
          clearProps: 'transform',
        },
        '-=0.38'
      );

    if (mobile && mobileLauncherDock) {
      gsap.fromTo(
        mobileLauncherDock,
        { yPercent: 100, opacity: 0 },
        { yPercent: 0, opacity: 1, duration: 0.45, ease: 'power3.out', clearProps: 'transform' }
      );
    }

    document.querySelectorAll('.card-sign-path, .card-folio-path').forEach((p, idx) => {
      const len = prepareSvgStroke(p);
      if (len > 0) {
        gsap.to(p, {
          strokeDashoffset: 0,
          duration: 1.0,
          delay: 0.45 + idx * 0.14,
          ease: 'power2.inOut',
        });
      }
    });
  }

  function runIntroPreloader(skipPreloader) {
    if (!preloaderEl) return;

    if (skipPreloader || !gsap || prefersReducedMotion) {
      preloaderEl.classList.add('is-done');
      preloaderEl.style.display = 'none';
      if (!skipPreloader) animateHeroEntrance();
      return;
    }

    const strokes = Array.from(preloaderEl.querySelectorAll('.pre-stroke'));
    strokes.forEach(prepareSvgStroke);

    const progress = { val: 0 };
    const tl = gsap.timeline({
      onComplete: () => {
        preloaderEl.classList.add('is-done');
        preloaderEl.style.display = 'none';
      },
    });

    tl.to(strokes, {
      strokeDashoffset: 0,
      duration: 0.62,
      stagger: 0.05,
      ease: 'power2.inOut',
    })
      .to(
        preloaderBar,
        {
          scaleX: 1,
          duration: 0.66,
          ease: 'power2.inOut',
        },
        0.05
      )
      .to(
        progress,
        {
          val: 100,
          duration: 0.66,
          ease: 'power2.inOut',
          onUpdate: () => {
            if (preloaderCounter) {
              preloaderCounter.textContent = String(Math.round(progress.val)).padStart(2, '0');
            }
          },
        },
        0.05
      )
      .to(preloaderEl, {
        clipPath: 'inset(0% 0% 100% 0%)',
        duration: 0.56,
        ease: 'power4.inOut',
        onStart: () => {
          window.setTimeout(animateHeroEntrance, 160);
        },
      });
  }

  function startDesktopLenis() {
    if (!Lenis || !gsap || prefersReducedMotion || lenis) return;
    lenis = new Lenis({
      duration: 1.12,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });
    if (ScrollTrigger) {
      lenis.on('scroll', ScrollTrigger.update);
    }
    tickerFn = (time) => {
      if (lenis) lenis.raf(time * 1000);
    };
    gsap.ticker.add(tickerFn);
    gsap.ticker.lagSmoothing(0);
    if (currentScreen !== 'home') lenis.stop();
  }

  function stopDesktopLenis() {
    if (tickerFn && gsap) {
      gsap.ticker.remove(tickerFn);
      tickerFn = null;
    }
    if (lenis) {
      lenis.destroy();
      lenis = null;
    }
  }

  function initScrollAndMatchMedia() {
    if (!gsap) return;
    if (ScrollTrigger) {
      gsap.registerPlugin(ScrollTrigger);
      ScrollTrigger.config({ ignoreMobileResize: true });
    }

    document.querySelectorAll('.studio-nav-link, .hero-cta-primary').forEach((link) => {
      link.addEventListener('click', (e) => {
        const href = link.getAttribute('href');
        if (!href || !href.startsWith('#')) return;
        const target = document.querySelector(href);
        if (!target) return;
        e.preventDefault();
        if (lenis) {
          lenis.scrollTo(target, { offset: -76 });
        } else {
          target.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
        }
      });
    });

    if (prefersReducedMotion || !ScrollTrigger) return;

    const mm = gsap.matchMedia();

    mm.add('(min-width: 901px)', () => {
      startDesktopLenis();

      gsap.to('.ambient-parallax-a', {
        y: -70,
        ease: 'none',
        scrollTrigger: {
          trigger: '#launcher-screen',
          start: 'top top',
          end: 'bottom bottom',
          scrub: 1,
        },
      });
      gsap.to('.ambient-parallax-b', {
        y: -120,
        ease: 'none',
        scrollTrigger: {
          trigger: '#launcher-screen',
          start: 'top top',
          end: 'bottom bottom',
          scrub: 1.2,
        },
      });
      gsap.to('.ambient-orb-indigo', {
        y: 140,
        x: 60,
        ease: 'none',
        scrollTrigger: {
          trigger: '#launcher-screen',
          start: 'top top',
          end: 'bottom bottom',
          scrub: 1.4,
        },
      });
      gsap.to('.ambient-orb-cyan', {
        y: -140,
        x: -60,
        ease: 'none',
        scrollTrigger: {
          trigger: '#launcher-screen',
          start: 'top top',
          end: 'bottom bottom',
          scrub: 1.4,
        },
      });

      const wfPath = document.querySelector('.workflow-connector-active');
      const wfLen = prepareSvgStroke(wfPath);
      if (wfPath && wfLen > 0) {
        gsap.to(wfPath, {
          strokeDashoffset: 0,
          ease: 'none',
          scrollTrigger: {
            trigger: '#workflow-showcase',
            start: 'top 78%',
            end: 'bottom 68%',
            scrub: 0.8,
          },
        });
      }

      return () => {
        stopDesktopLenis();
      };
    });

    mm.add('(max-width: 900px)', () => {
      stopDesktopLenis();
      return () => {};
    });

    mm.add('(prefers-reduced-motion: no-preference)', () => {
      document.querySelectorAll('.section-heading .kinetic-line').forEach((line) => {
        gsap.fromTo(
          line,
          { yPercent: 112, opacity: 0 },
          {
            yPercent: 0,
            opacity: 1,
            duration: 0.72,
            ease: 'power4.out',
            clearProps: 'transform',
            scrollTrigger: {
              trigger: line.closest('.section-header-block') || line,
              start: 'top 88%',
              once: true,
            },
          }
        );
      });

      gsap.fromTo(
        '.workflow-step',
        { y: 28, opacity: 0, scale: 0.97 },
        {
          y: 0,
          opacity: 1,
          scale: 1,
          duration: 0.6,
          stagger: 0.1,
          ease: 'power3.out',
          clearProps: 'transform',
          scrollTrigger: {
            trigger: '.workflow-steps',
            start: 'top 86%',
            once: true,
          },
        }
      );

      gsap.fromTo(
        '.bento-card',
        { y: 26, opacity: 0, scale: 0.97 },
        {
          y: 0,
          opacity: 1,
          scale: 1,
          duration: 0.6,
          stagger: 0.08,
          ease: 'power3.out',
          clearProps: 'transform',
          scrollTrigger: {
            trigger: '.specs-bento',
            start: 'top 86%',
            once: true,
          },
        }
      );

      gsap.to('.ambient-spline-1', {
        y: -10,
        duration: 6.5,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
      gsap.to('.ambient-spline-2', {
        y: 12,
        duration: 8,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
    });
  }

  function initMicroInteractions() {
    if (prefersReducedMotion) return;

    const isDesktopPointer =
      window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    if (isDesktopPointer) {
      let rafPending = false;
      let lastX = 0;
      let lastY = 0;
      let lastTarget = null;
      let activeMagnetic = null;

      window.addEventListener(
        'pointermove',
        (e) => {
          if (isMobileViewport()) return;
          lastX = e.clientX;
          lastY = e.clientY;
          lastTarget = e.target;
          if (rafPending) return;
          rafPending = true;

          window.requestAnimationFrame(() => {
            rafPending = false;
            const glowEl = lastTarget?.closest?.('.glow-surface');
            if (glowEl) {
              const rect = glowEl.getBoundingClientRect();
              glowEl.style.setProperty('--mx', `${lastX - rect.left}px`);
              glowEl.style.setProperty('--my', `${lastY - rect.top}px`);
            }

            const magEl = lastTarget?.closest?.('.magnetic');
            if (activeMagnetic && activeMagnetic !== magEl && gsap) {
              gsap.to(activeMagnetic, {
                x: 0,
                y: 0,
                duration: 0.36,
                ease: 'power3.out',
                overwrite: 'auto',
              });
              activeMagnetic = null;
            }

            if (magEl && gsap && !magEl.disabled) {
              activeMagnetic = magEl;
              const rect = magEl.getBoundingClientRect();
              const strength = magEl.classList.contains('polaroid-card') ? 6 : 8;
              const dx = ((lastX - rect.left) / Math.max(1, rect.width) - 0.5) * strength;
              const dy = ((lastY - rect.top) / Math.max(1, rect.height) - 0.5) * strength;
              gsap.to(magEl, {
                x: dx,
                y: dy,
                duration: 0.28,
                ease: 'power2.out',
                overwrite: 'auto',
              });
            }
          });
        },
        { passive: true }
      );
    }

    const touchSelector =
      '.btn-primary, .btn-secondary, .seg-btn, .corner-btn, .dpad-btn, .back-btn, .editor-tool-btn, .foliar-ink-btn, .mobile-dock-btn, .polaroid-card';

    let pressedEl = null;

    document.addEventListener(
      'pointerdown',
      (e) => {
        const el = e.target.closest(touchSelector);
        if (!el || el.disabled) return;
        pressedEl = el;
        el.classList.add('is-pressed');
        if (gsap) {
          gsap.to(el, {
            scale: 0.96,
            duration: 0.1,
            ease: 'power2.out',
            overwrite: 'auto',
          });
        }
      },
      { passive: true }
    );

    const releaseTouch = () => {
      if (!pressedEl) return;
      const target = pressedEl;
      pressedEl = null;
      target.classList.remove('is-pressed');
      if (gsap) {
        gsap.to(target, {
          scale: 1,
          duration: 0.32,
          ease: 'back.out(2.2)',
          overwrite: 'auto',
          clearProps: 'transform',
        });
      }
    };

    document.addEventListener('pointerup', releaseTouch, { passive: true });
    document.addEventListener('pointercancel', releaseTouch, { passive: true });
  }

  function initMobileDocksAndSheets() {
    if (mobileLauncherDock) {
      const btnMap = {
        anexos: 'open-anexos-btn',
        unir: 'open-unir-btn',
        editor: 'open-editor-btn',
        foliar: 'open-foliar-btn',
      };
      mobileLauncherDock.querySelectorAll('[data-launch-tool]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const targetId = btnMap[btn.dataset.launchTool];
          document.getElementById(targetId)?.click();
        });
      });
    }

    const modalPairs = [
      { modalId: 'merge-modal', closeBtnId: 'merge-modal-close-btn' },
      { modalId: 'editor-sign-modal', closeBtnId: 'editor-sign-close-btn' },
    ];

    modalPairs.forEach(({ modalId, closeBtnId }) => {
      const modal = document.getElementById(modalId);
      const sheet = modal?.querySelector('.modal-sheet');
      const grabber = modal?.querySelector('.sheet-grabber');
      if (!modal || !sheet || !grabber) return;

      let startY = 0;
      let deltaY = 0;
      let dragging = false;

      grabber.addEventListener(
        'pointerdown',
        (e) => {
          if (!isMobileViewport()) return;
          dragging = true;
          startY = e.clientY;
          deltaY = 0;
          grabber.setPointerCapture?.(e.pointerId);
        },
        { passive: true }
      );

      grabber.addEventListener(
        'pointermove',
        (e) => {
          if (!dragging) return;
          deltaY = Math.max(0, e.clientY - startY);
          if (gsap) {
            gsap.set(sheet, { y: deltaY });
          } else {
            sheet.style.transform = `translateY(${deltaY}px)`;
          }
        },
        { passive: true }
      );

      const finishSwipe = () => {
        if (!dragging) return;
        dragging = false;
        if (deltaY > 80) {
          if (gsap) gsap.set(sheet, { clearProps: 'transform' });
          else sheet.style.transform = '';
          document.getElementById(closeBtnId)?.click();
        } else if (gsap) {
          gsap.to(sheet, { y: 0, duration: 0.25, ease: 'power3.out', clearProps: 'transform' });
        } else {
          sheet.style.transform = '';
        }
      };

      grabber.addEventListener('pointerup', finishSwipe, { passive: true });
      grabber.addEventListener('pointercancel', finishSwipe, { passive: true });
    });
  }

  function transitionScreen(screenName, applySwap) {
    if (!gsap || prefersReducedMotion || !curtainEl) {
      applySwap();
      updateBodyScrollMode(screenName);
      return;
    }

    if (isTransitioning) {
      gsap.killTweensOf(curtainEl);
    }
    isTransitioning = true;

    if (curtainLabel) {
      curtainLabel.textContent = SCREEN_TITLES[screenName] || 'DOCUMENTOS';
    }

    const tl = gsap.timeline({
      onComplete: () => {
        isTransitioning = false;
        gsap.set(curtainEl, { clipPath: 'inset(100% 0% 0% 0%)' });
      },
    });

    tl.fromTo(
      curtainEl,
      { clipPath: 'inset(100% 0% 0% 0%)' },
      { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.28, ease: 'power3.inOut' }
    )
      .add(() => {
        applySwap();
        updateBodyScrollMode(screenName);
      })
      .to(curtainEl, {
        clipPath: 'inset(0% 0% 100% 0%)',
        duration: 0.34,
        delay: 0.04,
        ease: 'power3.out',
        onStart: () => {
          animateWorkspaceEntrance(screenName);
        },
      });
  }

  function bindEventReactions() {
    if (!events) return;

    events.on('pdfapp:screen-change', ({ screen }) => {
      updateBodyScrollMode(screen);
    });

    events.on('pdfapp:modal-open', ({ id }) => {
      if (!gsap || prefersReducedMotion || !id) return;
      const backdrop = document.getElementById(id);
      const sheet = backdrop?.querySelector('.modal-sheet');
      if (!backdrop || !sheet) return;

      gsap.fromTo(backdrop, { opacity: 0 }, { opacity: 1, duration: 0.22, ease: 'power2.out' });
      if (isMobileViewport()) {
        gsap.fromTo(
          sheet,
          { yPercent: 100, opacity: 1 },
          { yPercent: 0, duration: 0.34, ease: 'power3.out', clearProps: 'transform' }
        );
      } else {
        gsap.fromTo(
          sheet,
          { opacity: 0, y: 24, scale: 0.94 },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 0.34,
            ease: 'back.out(1.4)',
            clearProps: 'transform',
          }
        );
      }
    });

    events.on('pdfapp:items-updated', ({ scope }) => {
      if (!gsap || prefersReducedMotion) return;
      let items = null;
      if (scope === 'anexos') items = document.querySelectorAll('#annex-list .annex-item');
      else if (scope === 'merge') items = document.querySelectorAll('#merge-grid .merge-card');
      else if (scope === 'foliar') items = document.querySelectorAll('#foliar-file-list .annex-item');
      if (!items || !items.length) return;

      gsap.fromTo(
        items,
        { opacity: 0, y: 10 },
        {
          opacity: 1,
          y: 0,
          duration: 0.26,
          stagger: 0.03,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        }
      );
    });

    events.on('pdfapp:action-success', ({ title }) => {
      showToast(title, false);
    });

    events.on('pdfapp:error', ({ message }) => {
      showToast(message, true);
    });
  }

  const initialHash = window.location.hash;
  const skipPreloader =
    initialHash === '#anexos' ||
    initialHash === '#unir' ||
    initialHash === '#editar' ||
    initialHash === '#foliar';

  initScrollAndMatchMedia();
  initMicroInteractions();
  initMobileDocksAndSheets();
  bindEventReactions();
  runIntroPreloader(skipPreloader);

  window.__PdfMotion = {
    transitionScreen,
    showToast,
    setMobileWorkspacePane,
    refreshScroll: () => ScrollTrigger && ScrollTrigger.refresh(),
    getLenis: () => lenis,
  };
})();
