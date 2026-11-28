/**
 * Tương tác của trang giai đoạn: lọc làn, bảng chi tiết, nhảy "Cùng lúc đó",
 * viên "Đang xem", bảng "Đi tới năm", giao diện sáng/tối. Không phụ thuộc thư viện nào.
 * Nội dung bảng chi tiết lấy từ các <article id="chi-tiet-…"> đã dựng sẵn trong HTML.
 */

const LANES = ['vn', 'sea', 'cn', 'eu', 'am'] as const;
type Lane = (typeof LANES)[number];
type PanelState = { e: string; n: number; p: number } | null;

const $ = <T extends HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel);
const $$ = <T extends HTMLElement>(sel: string, root: ParentNode = document) => [...root.querySelectorAll<T>(sel)];

const root = document.documentElement;
const tl = $('#tl')!;
const bands = $$('.band', tl);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const mqPhone = matchMedia('(max-width: 639.98px)');
const mqDesktop = matchMedia('(min-width: 1024px)');
const smooth = (): ScrollBehavior => (reduced.matches ? 'auto' : 'smooth');

/* ---------------------------------------------------------------- toast */
const toastEl = $('#toast')!;
let toastTimer = 0;
function toast(msg: string) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.classList.remove('show');
    toastEl.textContent = '';
  }, 3000);
}

/* ---------------------------------------------------------------- lọc làn + mức quan trọng */
const boot = (window as unknown as { __tl?: { lanes: Lane[]; major: boolean } }).__tl ?? { lanes: [...LANES], major: false };
const state = {
  lanes: [...boot.lanes] as Lane[], // theo thứ tự bật, để biết làn nào "cũ nhất"
  major: boot.major,
  expanded: new Set<string>(),
};
const laneChips = $$<HTMLButtonElement>('.lane-chip', tl);
const sigToggle = $<HTMLButtonElement>('#sig-toggle')!;
const laneName = (l: string) => laneChips.find((c) => c.dataset.lane === l)?.dataset.name ?? l;
const maxLanes = () => (!mqPhone.matches && !mqDesktop.matches ? 3 : 5);
const PHONE_CAP = 4;

function apply() {
  for (const lane of LANES) tl.classList.toggle(`off-${lane}`, !state.lanes.includes(lane));
  tl.classList.toggle('only-major', state.major);
  for (const chip of laneChips) {
    const on = state.lanes.includes(chip.dataset.lane as Lane);
    chip.setAttribute('aria-pressed', String(on));
    if (on && state.lanes.length === 1) chip.setAttribute('aria-disabled', 'true');
    else chip.removeAttribute('aria-disabled');
  }
  sigToggle.setAttribute('aria-pressed', String(state.major));

  for (const band of bands) {
    const cards = $$('.card', band);
    const visible = cards.filter((c) => state.lanes.includes(c.dataset.lane as Lane) && (!state.major || c.dataset.sig === '3'));
    for (const c of cards) c.classList.remove('is-over');
    const more = $<HTMLButtonElement>('.more-btn', band)!;
    const over = mqPhone.matches ? visible.length - PHONE_CAP : 0;
    if (over > 0) {
      if (state.expanded.has(band.id)) {
        more.textContent = 'Thu gọn';
        more.setAttribute('aria-expanded', 'true');
      } else {
        // giữ lại 4 thẻ: ưu tiên mức quan trọng, rồi tới năm
        const ranked = [...visible].sort((a, b) => Number(b.dataset.sig) - Number(a.dataset.sig) || Number(a.dataset.year) - Number(b.dataset.year));
        for (const c of ranked.slice(PHONE_CAP)) c.classList.add('is-over');
        more.textContent = `+${over} sự kiện nữa`;
        more.setAttribute('aria-expanded', 'false');
      }
      more.hidden = false;
    } else more.hidden = true;
    const empty = visible.length === 0;
    band.classList.toggle('is-empty', empty);
    $('.band-empty', band)!.hidden = !empty || band.classList.contains('band--none');
  }
}

function writeUrl() {
  const q = new URLSearchParams(location.search);
  q.set('lan', LANES.filter((l) => state.lanes.includes(l)).join(','));
  if (state.major) q.set('muc', '3');
  else q.delete('muc');
  history.replaceState(history.state, '', `${location.pathname}?${q.toString().replace(/%2C/g, ',')}${location.hash}`);
}

/** Bật một làn; trên máy tính bảng chỉ có 3 cột nên làn bật lâu nhất (trừ Đại Việt) nhường chỗ. */
function enableLane(lane: Lane, announce = true) {
  if (state.lanes.includes(lane)) return;
  state.lanes.push(lane);
  let dropped: Lane | undefined;
  if (state.lanes.length > maxLanes()) {
    dropped = state.lanes.find((l) => l !== 'vn' && l !== lane) ?? state.lanes[0];
    state.lanes = state.lanes.filter((l) => l !== dropped);
  }
  if (announce) toast(dropped ? `Đã bật làn ${laneName(lane)}, tạm ẩn làn ${laneName(dropped)}` : `Đã bật làn ${laneName(lane)}`);
}

/** Giữ nguyên vị trí đọc khi nội dung phía trên thay đổi chiều cao. */
function keepPlace(anchor: HTMLElement | null, change: () => void) {
  const before = anchor?.getBoundingClientRect().top;
  change();
  if (anchor && before !== undefined) {
    const after = anchor.getBoundingClientRect().top;
    if (Math.abs(after - before) > 1) window.scrollBy({ top: after - before, behavior: 'instant' as ScrollBehavior });
  }
}

tl.addEventListener('click', (ev) => {
  const t = ev.target as HTMLElement;
  const chip = t.closest<HTMLButtonElement>('.lane-chip');
  if (chip) {
    const lane = chip.dataset.lane as Lane;
    const band = currentBand();
    keepPlace(band, () => {
      if (state.lanes.includes(lane)) {
        if (state.lanes.length === 1) return toast('Cần bật ít nhất một làn');
        state.lanes = state.lanes.filter((l) => l !== lane);
      } else enableLane(lane, maxLanes() < 5);
      apply();
    });
    writeUrl();
    return;
  }
  const sig = t.closest<HTMLButtonElement>('.sig-toggle');
  if (sig) {
    const band = currentBand();
    keepPlace(band, () => {
      state.major = !state.major;
      apply();
    });
    writeUrl();
    return;
  }
  const more = t.closest<HTMLButtonElement>('.more-btn');
  if (more) {
    const band = more.closest<HTMLElement>('.band')!;
    if (state.expanded.has(band.id)) state.expanded.delete(band.id);
    else state.expanded.add(band.id);
    apply();
    return;
  }
  const hidden = t.closest<HTMLButtonElement>('.hidden-chip');
  if (hidden) {
    const band = hidden.closest<HTMLElement>('.band')!;
    keepPlace(band, () => {
      enableLane(hidden.dataset.lane as Lane);
      apply();
    });
    writeUrl();
    $<HTMLElement>(`.card[data-lane="${hidden.dataset.lane}"]:not(.is-over)`, band)?.focus({ preventScroll: true });
  }
});

mqPhone.addEventListener('change', apply);
mqDesktop.addEventListener('change', () => {
  while (state.lanes.length > maxLanes()) state.lanes.splice(state.lanes.findIndex((l) => l !== 'vn'), 1);
  apply();
});

/* ---------------------------------------------------------------- viên "Đang xem" */
const controls = $('#tl-controls')!;
const pillValue = $('#year-pill-v')!;
const pill = $<HTMLButtonElement>('#year-pill')!;
let activeBand: HTMLElement | null = null;

function currentBand(): HTMLElement | null {
  return activeBand;
}
/**
 * Dải "đang xem" = dải nằm ngay dưới cụm điều khiển dính. Tính lại theo khung hình khi cuộn
 * (30 dải, rất nhẹ) thay vì IntersectionObserver, vì chiều cao cụm điều khiển thay đổi
 * khi mở bảng chi tiết hoặc xoay máy và làm rootMargin lệch.
 */
const topbar = $('.topbar')!;
function refreshPill() {
  // bảng chi tiết (màn hình lớn) luôn bắt đầu ngay dưới thanh trên, kể cả khi thông báo bản nháp còn hiện
  root.style.setProperty('--panel-top', `${Math.max(Math.round(topbar.getBoundingClientRect().bottom), 0)}px`);
  const line = controls.getBoundingClientRect().bottom + 28;
  const first = bands[0].getBoundingClientRect();
  const last = bands[bands.length - 1].getBoundingClientRect();
  if (first.top > line || last.bottom < line) {
    pillValue.textContent = '1200–1400';
    if (first.top > line) activeBand = null;
    return;
  }
  activeBand = bands.find((b) => b.getBoundingClientRect().bottom > line) ?? activeBand;
  if (activeBand) pillValue.textContent = activeBand.dataset.label!;
}
let pillFrame = 0;
const queuePill = () => {
  if (pillFrame) return;
  pillFrame = requestAnimationFrame(() => {
    pillFrame = 0;
    refreshPill();
  });
};
window.addEventListener('scroll', queuePill, { passive: true });
window.addEventListener('resize', queuePill);
new ResizeObserver(() => {
  tl.style.setProperty('--ctl-h', `${Math.round(controls.getBoundingClientRect().height)}px`);
  queuePill();
}).observe(controls);

function scrollToBand(band: HTMLElement, focusCard = false) {
  band.scrollIntoView({ block: 'start', behavior: smooth() });
  if (focusCard) $<HTMLElement>('.card:not(.is-over)', band)?.focus({ preventScroll: true });
}
const bandOfYear = (y: number) => bands.find((b) => y >= Number(b.dataset.from) && y <= Number(b.dataset.to)) ?? bands[bands.length - 1];

/* ---------------------------------------------------------------- bảng "Đi tới năm" */
const jump = $<HTMLDialogElement>('#jump')!;
const range = $<HTMLInputElement>('#jump-range')!;
const jumpOut = $('#jump-out')!;
const marker = $('[data-strip-marker]', jump);
function syncJump() {
  const y = Number(range.value);
  jumpOut.textContent = y >= 1400 ? '1400' : `${y}–${y + 9}`;
  range.setAttribute('aria-valuetext', y >= 1400 ? 'năm 1400' : `từ ${y} đến ${y + 9}`);
  if (marker) {
    const track = $('.strip-track', jump)!;
    marker.style.transform = `translateX(${((y - 1200) / 200) * track.getBoundingClientRect().width}px)`;
  }
}
pill.addEventListener('click', () => {
  range.value = String(Math.floor(Number(activeBand?.dataset.from ?? 1200) / 10) * 10);
  jump.showModal();
  pill.setAttribute('aria-expanded', 'true');
  syncJump();
  range.focus();
});
range.addEventListener('input', syncJump);
jump.addEventListener('close', () => pill.setAttribute('aria-expanded', 'false'));
jump.addEventListener('click', (ev) => {
  const t = ev.target as HTMLElement;
  const go = (y: number) => {
    jump.close();
    scrollToBand(bandOfYear(y));
  };
  if (t === jump || t.closest('#jump-close')) jump.close();
  else if (t.closest('#jump-go')) go(Number(range.value));
  else {
    const mark = t.closest<HTMLElement>('.jump-mark');
    if (mark) go(Number(mark.dataset.year));
  }
});

/* ---------------------------------------------------------------- bảng chi tiết */
const panel = $<HTMLDialogElement>('#panel')!;
const panelBody = $('#panel-body')!;
const panelBack = $<HTMLButtonElement>('#panel-back')!;
const panelHead = $('#panel-head')!;
let trigger: HTMLElement | null = null;
let currentId: string | null = null;

const detailOf = (id: string) => document.getElementById(`chi-tiet-${id}`);
const cardOf = (id: string) => document.getElementById(`e=${id}`);

function eventIdFromHash(): string | null {
  const h = decodeURIComponent(location.hash.slice(1));
  const id = h.startsWith('e=') ? h.slice(2) : h.startsWith('chi-tiet-') ? h.slice(9) : h;
  return id && detailOf(id) ? id : null;
}

function markSelected(id: string | null) {
  for (const el of $$('.is-selected')) {
    el.classList.remove('is-selected');
    el.removeAttribute('aria-current');
  }
  if (!id) return;
  const card = cardOf(id);
  card?.classList.add('is-selected');
  card?.setAttribute('aria-current', 'true');
  $(`.rail-dot[data-event="${id}"]`)?.classList.add('is-selected');
}

/** Đưa thẻ đích vào tầm nhìn: bật làn nếu đang ẩn, bỏ lọc/thu gọn nếu cần, cuộn tới giữa, nháy một lần. */
function reveal(id: string, instant = false) {
  const card = cardOf(id);
  if (!card) return;
  const lane = card.dataset.lane as Lane;
  const before = state.lanes.join() + state.major;
  enableLane(lane);
  if (state.major && card.dataset.sig !== '3') {
    state.major = false;
    toast('Đã tắt lọc “Chỉ bước ngoặt” để hiện sự kiện này');
  }
  const band = card.closest<HTMLElement>('.band')!;
  apply();
  if (card.classList.contains('is-over')) {
    state.expanded.add(band.id);
    apply();
  }
  if (before !== state.lanes.join() + state.major) writeUrl();
  requestAnimationFrame(() => {
    card.scrollIntoView({ block: 'center', behavior: instant ? 'instant' as ScrollBehavior : smooth() });
    // Bố cục còn đổi sau khi bắt đầu cuộn (bảng chi tiết làm cột hẹp lại, phông chữ tải xong):
    // đích cuộn tính lúc đầu có thể lệch cả nghìn px. Kiểm tra lại khi mọi thứ đã yên.
    const settle = () => {
      if (currentId !== id && panel.open) return;
      const r = card.getBoundingClientRect();
      const top = controls.getBoundingClientRect().bottom;
      if (r.top < top || r.bottom > window.innerHeight) card.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior });
    };
    setTimeout(settle, instant ? 300 : 900);
    if (instant) document.fonts?.ready.then(() => setTimeout(settle, 50));
    card.classList.remove('pulse');
    void card.offsetWidth;
    card.classList.add('pulse');
    card.addEventListener('animationend', () => card.classList.remove('pulse'), { once: true });
    if (reduced.matches) setTimeout(() => card.classList.remove('pulse'), 50);
  });
}

function show(id: string, from: HTMLElement | null, doReveal: boolean, instant = false): boolean {
  const src = detailOf(id);
  if (!src) return false;
  panelBody.innerHTML = src.innerHTML;
  panel.dataset.lane = src.dataset.lane;
  panel.setAttribute('aria-label', `Chi tiết sự kiện: ${src.dataset.title}`);
  panelBody.scrollTop = 0;
  panelBody.classList.remove('swap');
  void panelBody.offsetWidth;
  panelBody.classList.add('swap');
  currentId = id;
  markSelected(id);
  if (!panel.open) {
    trigger = from;
    // trên màn hình lớn, mở bảng làm các cột hẹp lại: giữ thẻ vừa bấm đứng yên
    keepPlace(cardOf(id), () => {
      if (mqDesktop.matches) panel.show();
      else panel.showModal();
      root.classList.add('panel-open');
    });
    panel.style.transform = '';
    panelBody.focus({ preventScroll: true });
    // cụm điều khiển có thể cao thêm khi cột hẹp lại: đừng để thẻ đang chọn chui xuống dưới nó
    if (mqDesktop.matches && !doReveal) setTimeout(() => cardOf(id)?.scrollIntoView({ block: 'nearest', behavior: smooth() }), 220);
  }
  if (doReveal) reveal(id, instant);
  return true;
}

function hide() {
  if (!panel.open) return;
  keepPlace(currentId ? cardOf(currentId) : null, () => {
    panel.close();
    root.classList.remove('panel-open');
  });
  const back = trigger && trigger.isConnected && trigger.offsetParent !== null ? trigger : currentId ? cardOf(currentId) : null;
  markSelected(null);
  currentId = null;
  trigger = null;
  back?.focus({ preventScroll: true });
}

function syncBack() {
  const st = history.state as PanelState;
  panelBack.hidden = !(st?.e && st.n > 1);
}

function openEvent(id: string, from: HTMLElement | null) {
  const cur = history.state as PanelState;
  if (panel.open && cur?.e === id) return;
  const fromCard = !!from?.classList.contains('card');
  const chained = panel.open && !!cur?.e;
  if (!show(id, from, !fromCard || chained)) return;
  const st: PanelState = chained ? { e: id, n: cur!.n + 1, p: cur!.p + 1 } : { e: id, n: 1, p: 1 };
  history.pushState(st, '', `${location.pathname}${location.search}#e=${id}`);
  syncBack();
}

function closePanel() {
  const st = history.state as PanelState;
  if (st?.e && st.p > 0 && st.p === st.n) {
    history.go(-st.p); // popstate sẽ đóng bảng
  } else {
    hide();
    history.replaceState(null, '', location.pathname + location.search);
  }
}

/** Trình duyệt Back/Forward hoặc đổi hash thủ công. */
function syncFromLocation(ev?: Event | number) {
  const initial = !(ev instanceof Event); // lần tải trang đầu tiên: nhảy thẳng tới thẻ, không cuộn mượt
  const id = eventIdFromHash();
  if (id) {
    if (id !== currentId || !panel.open) show(id, null, true, initial);
    if (!(history.state as PanelState)?.e) history.replaceState({ e: id, n: 1, p: 0 }, '');
    syncBack();
  } else {
    hide();
    const target = location.hash.startsWith('#nv-') ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
    if (target instanceof HTMLDetailsElement) {
      target.open = true;
      $$('.person.is-target').forEach((p) => p.classList.remove('is-target'));
      target.classList.add('is-target');
    }
  }
}
window.addEventListener('popstate', syncFromLocation);

document.addEventListener('click', (ev) => {
  if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
  const link = (ev.target as HTMLElement).closest<HTMLAnchorElement>('a[data-event]');
  if (!link) return;
  ev.preventDefault();
  openEvent(link.dataset.event!, link.closest('#panel') ? trigger : link);
});
// thẻ là liên kết nhưng hành xử như nút: phím cách cũng mở
document.addEventListener('keydown', (ev) => {
  const el = ev.target as HTMLElement;
  if (ev.key === ' ' && el.matches?.('a[data-event]')) {
    ev.preventDefault();
    el.click();
  }
});

$('#panel-close')!.addEventListener('click', closePanel);
panelBack.addEventListener('click', () => history.back());
panel.addEventListener('cancel', (ev) => {
  ev.preventDefault();
  closePanel();
});
panel.addEventListener('click', (ev) => {
  if (ev.target === panel) closePanel(); // chạm vào nền mờ
});

// vuốt xuống để đóng (tấm trượt trên điện thoại)
let dragY: number | null = null;
panelHead.addEventListener('pointerdown', (ev) => {
  if (mqDesktop.matches || (ev.target as HTMLElement).closest('button')) return;
  dragY = ev.clientY;
  panelHead.setPointerCapture(ev.pointerId);
});
panelHead.addEventListener('pointermove', (ev) => {
  if (dragY === null) return;
  panel.style.transform = `translateY(${Math.max(ev.clientY - dragY, 0)}px)`;
});
const endDrag = (ev: PointerEvent) => {
  if (dragY === null) return;
  const dy = ev.clientY - dragY;
  dragY = null;
  panel.style.transform = '';
  if (dy > 90) closePanel();
};
panelHead.addEventListener('pointerup', endDrag);
panelHead.addEventListener('pointercancel', endDrag);

/* ---------------------------------------------------------------- phím tắt */
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && panel.open && !panel.matches(':modal') && !jump.open) {
    ev.preventDefault();
    closePanel();
    return;
  }
  if (ev.key !== '[' && ev.key !== ']') return;
  if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
  const el = ev.target as HTMLElement;
  if (el.matches?.('input, textarea, select, [contenteditable]') || jump.open || panel.matches(':modal')) return;
  const i = activeBand ? bands.indexOf(activeBand) : -1;
  const next = bands[Math.min(Math.max(i + (ev.key === ']' ? 1 : -1), 0), bands.length - 1)];
  if (next) {
    ev.preventDefault();
    activeBand = next;
    scrollToBand(next, true);
  }
});

/* ---------------------------------------------------------------- mục đang xem trên thanh điều hướng */
const navLinks = $$<HTMLAnchorElement>('[data-nav]');
const sections = [...new Set(navLinks.map((a) => a.dataset.nav!))].map((id) => document.getElementById(id)).filter((s): s is HTMLElement => !!s);
const seen = new Set<string>();
const sectionObserver = new IntersectionObserver(
  (entries) => {
    for (const e of entries) e.isIntersecting ? seen.add(e.target.id) : seen.delete(e.target.id);
    const cur = sections.find((s) => seen.has(s.id))?.id;
    for (const a of navLinks) {
      if (a.dataset.nav === cur) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    }
  },
  { rootMargin: '-45% 0px -50% 0px' },
);
sections.forEach((s) => sectionObserver.observe(s));

/* ---------------------------------------------------------------- giao diện + thông báo bản nháp */
const themeBtn = $<HTMLButtonElement>('#theme-toggle')!;
const themeLabel = $('#theme-label')!;
const THEMES = ['auto', 'light', 'dark'] as const;
const THEME_TEXT = { auto: 'Tự động', light: 'Sáng', dark: 'Tối' } as const;
function setTheme(t: (typeof THEMES)[number]) {
  if (t === 'auto') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', t);
  themeLabel.textContent = THEME_TEXT[t];
  themeBtn.setAttribute('aria-label', `Giao diện: ${t === 'auto' ? 'theo thiết bị' : THEME_TEXT[t].toLowerCase()}. Bấm để đổi.`);
  try {
    if (t === 'auto') localStorage.removeItem('svss-theme');
    else localStorage.setItem('svss-theme', t);
  } catch {
    /* trình duyệt chặn lưu trữ: vẫn đổi được trong phiên này */
  }
}
const themeNow = () => (root.getAttribute('data-theme') as 'light' | 'dark' | null) ?? 'auto';
setTheme(themeNow());
themeBtn.addEventListener('click', () => setTheme(THEMES[(THEMES.indexOf(themeNow()) + 1) % THEMES.length]));

$('#draft-close')?.addEventListener('click', () => {
  root.classList.add('draft-ok');
  try {
    sessionStorage.setItem('svss-draft-ok', '1');
  } catch {
    /* bỏ qua */
  }
});

/* ---------------------------------------------------------------- khởi động */
apply();
refreshPill();
if (eventIdFromHash()) requestAnimationFrame(syncFromLocation);
else if (location.hash.startsWith('#nv-')) syncFromLocation();
