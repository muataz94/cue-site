const link = document.querySelector<HTMLAnchorElement>('.to-top');

if (link !== null) {
  let scheduled = false;

  const update = () => {
    link.hidden = window.scrollY <= window.innerHeight;
    scheduled = false;
  };

  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    window.requestAnimationFrame(update);
  };

  update();
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule, { passive: true });
}
