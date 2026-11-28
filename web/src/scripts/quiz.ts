/** Đố vui: từng câu một, phản hồi ngay, chấm điểm cuối. Không lưu gì. */
const quiz = document.querySelector<HTMLElement>('[data-quiz]');
if (quiz) {
  const items = [...quiz.querySelectorAll<HTMLElement>('.q')];
  const end = quiz.querySelector<HTMLElement>('.quiz-end')!;
  let score = 0;

  const showItem = (i: number, focus = true) => {
    items.forEach((q, qi) => q.classList.toggle('is-active', qi === i));
    end.hidden = i < items.length;
    if (i < items.length) {
      if (focus) {
        items[i].querySelector<HTMLElement>('.q-opt')?.focus({ preventScroll: true });
        quiz.scrollIntoView({ block: 'nearest' });
      }
    } else {
      const total = items.length;
      end.querySelector('.quiz-score')!.textContent = `${score}/${total}`;
      end.querySelector('.quiz-end-text')!.textContent =
        score === total ? `Đúng cả ${total} câu.` : score === 0 ? 'Chưa đúng câu nào. Đọc lại dòng thời gian rồi thử lần nữa nhé.' : `Bạn trả lời đúng ${score} trên ${total} câu.`;
      end.focus({ preventScroll: true });
      // khối đố vui ngắn lại khi hết câu: kéo bảng điểm về giữa màn hình
      end.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  };

  const reset = () => {
    score = 0;
    for (const q of items) {
      q.querySelector<HTMLElement>('.q-explain')!.hidden = true;
      for (const o of q.querySelectorAll<HTMLButtonElement>('.q-opt')) {
        o.disabled = false;
        o.classList.remove('is-right', 'is-wrong');
        o.querySelector('.q-mark')!.textContent = '';
      }
    }
  };

  quiz.addEventListener('click', (ev) => {
    const t = ev.target as HTMLElement;
    const opt = t.closest<HTMLButtonElement>('.q-opt');
    if (opt && !opt.disabled) {
      const q = opt.closest<HTMLElement>('.q')!;
      const answer = Number(q.dataset.answer);
      const picked = Number(opt.dataset.i);
      const right = picked === answer;
      if (right) score++;
      for (const o of q.querySelectorAll<HTMLButtonElement>('.q-opt')) {
        const i = Number(o.dataset.i);
        o.disabled = true;
        if (i === answer) {
          o.classList.add('is-right');
          o.querySelector('.q-mark')!.textContent = ' (đáp án đúng)';
        } else if (i === picked) {
          o.classList.add('is-wrong');
          o.querySelector('.q-mark')!.textContent = ' (bạn chọn, chưa đúng)';
        }
      }
      const explain = q.querySelector<HTMLElement>('.q-explain')!;
      explain.querySelector('.q-verdict')!.textContent = right ? 'Đúng rồi.' : 'Chưa đúng.';
      explain.hidden = false;
      explain.focus({ preventScroll: true });
      return;
    }
    if (t.closest('.q-next')) {
      showItem(items.indexOf(t.closest<HTMLElement>('.q')!) + 1);
      return;
    }
    if (t.closest('.quiz-restart')) {
      reset();
      showItem(0);
    }
  });

  showItem(0, false);
}
