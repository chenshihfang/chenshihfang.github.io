(() => {
  'use strict';
  const venues = [...document.querySelectorAll('#publications .venue')];
  const videos = [...document.querySelectorAll('video[data-preview-base], #lightbox-video')];
  function fitVenue(venue) {
    const text = venue.querySelector('.venue-text');
    if (!text || !venue.clientWidth) return;
    venue.style.fontSize = '';
    const maximum = parseFloat(getComputedStyle(venue).fontSize);
    const available = venue.getBoundingClientRect().width - 1;
    const natural = text.getBoundingClientRect().width;
    const fitting = Math.min(maximum, maximum * available / natural);
    venue.style.fontSize = Math.max(1, fitting - 1).toFixed(2) + 'px';
  }
  function maskVideoEdges(video) {
    const box = video.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const style = getComputedStyle(video);
    const value = name => parseFloat(style[name]) || 0;
    const right = value('paddingRight') + value('borderRightWidth');
    const contentWidth = box.width - right - value('paddingLeft') - value('borderLeftWidth');
    const contentHeight = box.height - value('paddingTop') - value('paddingBottom') - value('borderTopWidth') - value('borderBottomWidth');
    const ratio = video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 16 / 9;
    const imageWidth = Math.min(contentWidth, contentHeight * ratio);
    const imageHeight = Math.min(contentHeight, contentWidth / ratio);
    const rightInset = right + Math.max(0, (contentWidth - imageWidth) / 2) + 1.5;
    const bottomInset = value('paddingBottom') + value('borderBottomWidth') + Math.max(0, (contentHeight - imageHeight) / 2) + 1.5;
    const leftInset = value('paddingLeft') + value('borderLeftWidth') + Math.max(0, (contentWidth - imageWidth) / 2) + 1.5;
    const topInset = value('paddingTop') + value('borderTopWidth') + Math.max(0, (contentHeight - imageHeight) / 2) + 1.5;
    video.style.clipPath = 'inset(' + [topInset, rightInset, bottomInset, leftInset].map(value => value.toFixed(2) + 'px').join(' ') + ')';
  }
  let pending = false;
  function refresh() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      venues.forEach(fitVenue);
      videos.forEach(maskVideoEdges);
    });
  }
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(refresh);
    venues.forEach(venue => observer.observe(venue));
    videos.forEach(video => observer.observe(video));
  }
  videos.forEach(video => video.addEventListener('loadedmetadata', refresh));
  window.addEventListener('resize', refresh);
  document.fonts?.ready.then(refresh);
  refresh();
})();
