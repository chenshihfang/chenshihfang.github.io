(() => {
  'use strict';
  const venues = [...document.querySelectorAll('#publications .venue')];
  const videos = [...document.querySelectorAll('video[data-preview-base], #lightbox-video')];
  function fitVenue(venue) {
    const text = venue.querySelector('.venue-text');
    if (!text || !venue.clientWidth) return;
    venue.style.fontSize = '';
    if (window.matchMedia('(max-width: 767.98px)').matches) return;
    const maximum = parseFloat(getComputedStyle(venue).fontSize);
    const available = venue.getBoundingClientRect().width - 1;
    const natural = text.getBoundingClientRect().width;
    const fitting = Math.min(maximum, maximum * available / natural);
    venue.style.fontSize = Math.max(1, fitting - 1).toFixed(2) + 'px';
  }
  // Paint above the decoded frame rather than clipping the video compositor layer
  // so fractional scaling cannot reveal slide-border pixels during playback.
  const edgeCovers = new WeakMap();
  function maskVideoEdges(video) {
    let cover = edgeCovers.get(video);
    if (!cover) {
      cover = document.createElement('span');
      cover.className = 'slide-edge-cover';
      cover.setAttribute('aria-hidden', 'true');
      video.parentElement.append(cover);
      edgeCovers.set(video, cover);
    }
    video.style.removeProperty('clip-path');
    const box = video.getBoundingClientRect();
    cover.hidden = !box.width || !box.height;
    if (cover.hidden) return;
    const parent = video.parentElement;
    const parentBox = parent.getBoundingClientRect();
    const style = getComputedStyle(video);
    const parentStyle = getComputedStyle(parent);
    const value = name => parseFloat(style[name]) || 0;
    const left = value('borderLeftWidth') + value('paddingLeft');
    const top = value('borderTopWidth') + value('paddingTop');
    const contentWidth = box.width - left - value('paddingRight') - value('borderRightWidth');
    const contentHeight = box.height - top - value('paddingBottom') - value('borderBottomWidth');
    const ratio = video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 16 / 9;
    const imageWidth = Math.min(contentWidth, contentHeight * ratio);
    const imageHeight = Math.min(contentHeight, contentWidth / ratio);
    const x = box.left - parentBox.left - (parseFloat(parentStyle.borderLeftWidth) || 0) + parent.scrollLeft + left + (contentWidth - imageWidth) / 2;
    const y = box.top - parentBox.top - (parseFloat(parentStyle.borderTopWidth) || 0) + parent.scrollTop + top + (contentHeight - imageHeight) / 2;
    const density = window.devicePixelRatio || 1;
    const floor = n => Math.floor(n * density) / density;
    const ceil = n => Math.ceil(n * density) / density;
    const outerLeft = floor(x - 1);
    const outerTop = floor(y - 1);
    Object.assign(cover.style, {
      left: outerLeft + 'px',
      top: outerTop + 'px',
      width: (ceil(x + imageWidth + 1) - outerLeft) + 'px',
      height: (ceil(y + imageHeight + 1) - outerTop) + 'px'
    });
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
    videos.forEach(video => {
      observer.observe(video);
      observer.observe(video.parentElement);
    });
  }
  videos.forEach(video => {
    ['loadedmetadata', 'loadeddata', 'playing'].forEach(event => video.addEventListener(event, refresh));
  });
  window.addEventListener('resize', refresh);
  document.fonts?.ready.then(refresh);
  refresh();
})();
