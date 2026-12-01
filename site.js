'use strict';

// Pre-filter previews for the actual screen density instead of downscaling
// the full-resolution video with the browser's fast texture sampler.
const previewWidths = [384, 480, 640, 800, 960, 1280, 1920];
const previewVideos = [...document.querySelectorAll('video[data-preview-base]')];
function refreshPreviewSources() {
  previewVideos.forEach(video => {
    if (video.dataset.previewFallback === 'true') return;
    const rect = video.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const style = getComputedStyle(video);
    const width = rect.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const height = rect.height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    const pixels = Math.min(width, height * 16 / 9) * (window.devicePixelRatio || 1);
    const selectedWidth = previewWidths.find(size => size >= pixels);
    const base = video.dataset.previewBase;
    const revision = video.dataset.videoVersion ? '?v=' + encodeURIComponent(video.dataset.videoVersion) : '';
    const source = (selectedWidth ? base + '-preview-' + selectedWidth + '.mp4' : base + '.mp4') + revision;
    video.dataset.previewWidth = selectedWidth || 'original';
    const currentSource = video.getAttribute('src') || video.querySelector('source')?.getAttribute('src');
    if (currentSource === source) return;
    const position = video.currentTime;
    video.addEventListener('loadedmetadata', () => {
      if (position && Number.isFinite(video.duration)) video.currentTime = Math.min(position, video.duration - 0.01);
    }, { once: true });
    video.src = source;
    video.load();
    video.play().catch(() => {});
  });
}
let previewResizeTimer;
function schedulePreviewRefresh() {
  clearTimeout(previewResizeTimer);
  previewResizeTimer = setTimeout(refreshPreviewSources, 150);
}
previewVideos.forEach(video => {
  const useOriginal = () => {
    if (video.dataset.previewFallback === 'true') return;
    video.dataset.previewFallback = 'true';
    const revision = video.dataset.videoVersion ? '?v=' + encodeURIComponent(video.dataset.videoVersion) : '';
    video.src = video.dataset.previewBase + '.mp4' + revision;
    video.load();
    video.play().catch(() => {});
  };
  video.addEventListener('error', useOriginal);
  video.querySelector('source')?.addEventListener('error', useOriginal);
});
if (typeof ResizeObserver !== 'undefined') {
  const previewObserver = new ResizeObserver(schedulePreviewRefresh);
  previewVideos.forEach(video => previewObserver.observe(video));
}
window.addEventListener('resize', schedulePreviewRefresh);
refreshPreviewSources();

// Native dialog contains focus and supports Escape to close.
const lightbox = document.querySelector('#video-lightbox');
const enlargedVideo = document.querySelector('#lightbox-video');
const enlargedYouTube = document.querySelector('#lightbox-youtube');
const youtubeControls = document.querySelector('#youtube-controls');
const youtubePlay = document.querySelector('#youtube-play');
const videoStatus = document.querySelector('#lightbox-status');
let videoTrigger = null;
let youtubePlayer = null;
let youtubeApiPromise = null;
let youtubeRequest = 0;

// Keep pointer and keyboard focus outside the three presentation previews.
document.querySelectorAll('.ra-video-row iframe').forEach(frame => {
  frame.inert = true;
  frame.tabIndex = -1;
  frame.setAttribute('aria-hidden', 'true');
});

function loadYouTubeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!youtubeApiPromise) {
    youtubeApiPromise = new Promise((resolve, reject) => {
      const previousReady = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        previousReady?.();
        resolve(window.YT);
      };
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.onerror = () => reject(new Error('YouTube player unavailable'));
      document.head.append(script);
    }).catch(error => {
      youtubeApiPromise = null;
      throw error;
    });
  }
  return youtubeApiPromise;
}

// Use the same muted player API for inline and enlarged presentations.
// It starts playback explicitly without giving the embedded page input focus.
const youtubePreviewPlayers = [];
function connectYouTubePreviews() {
  loadYouTubeApi().then(api => {
    document.querySelectorAll('.ra-video-row iframe').forEach(frame => {
      const start = Number(new URL(frame.src).searchParams.get('start')) || 0;
      youtubePreviewPlayers.push(new api.Player(frame, {
        events: {
          onReady(event) {
            event.target.mute();
            event.target.playVideo();
          },
          onStateChange(event) {
            if (event.data === api.PlayerState.ENDED) {
              event.target.seekTo(start, true);
              event.target.playVideo();
            }
          }
        }
      }));
    });
  }).catch(() => {});
}
const youtubeGallery = document.querySelector('.ra-video-gallery');
if ('IntersectionObserver' in window) {
  const youtubeObserver = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    youtubeObserver.disconnect();
    connectYouTubePreviews();
  }, { rootMargin: '150px' });
  youtubeObserver.observe(youtubeGallery);
} else {
  connectYouTubePreviews();
}
document.querySelectorAll('[data-full-video]').forEach(button => {
  button.addEventListener('click', () => {
    videoTrigger = button;
    enlargedVideo.hidden = false;
    enlargedYouTube.hidden = true;
    const preview = button.dataset.previewSelector ? document.querySelector(button.dataset.previewSelector) : button.querySelector('video');
    document.querySelector('#lightbox-title').textContent = button.dataset.videoTitle;
    enlargedVideo.setAttribute('aria-label', button.dataset.videoTitle + ' video');
    enlargedVideo.poster = preview.poster;
    enlargedVideo.src = button.dataset.fullVideo;
    enlargedVideo.muted = true;
    videoStatus.textContent = 'Loading video…';
    lightbox.showModal();
    document.body.classList.add('lightbox-open');
    enlargedVideo.play().catch(() => {
      if (lightbox.open && !enlargedVideo.error) videoStatus.textContent = 'Press play to watch the video.';
    });
  });
});
document.querySelectorAll('[data-youtube-video]').forEach(button => {
  button.addEventListener('click', async () => {
    videoTrigger = button;
    const request = ++youtubeRequest;
    const preview = button.closest('.ra-video-card').querySelector('iframe');
    const source = new URL(preview.src);
    const videoId = source.pathname.split('/').pop();
    const start = Number(source.searchParams.get('start')) || 0;
    document.querySelector('#lightbox-title').textContent = button.dataset.videoTitle;
    enlargedVideo.hidden = true;
    enlargedYouTube.hidden = false;
    youtubeControls.hidden = false;
    youtubePlay.disabled = true;
    youtubePlay.textContent = 'Play';
    videoStatus.textContent = 'Loading video…';
    lightbox.showModal();
    document.body.classList.add('lightbox-open');
    try {
      const api = await loadYouTubeApi();
      if (request !== youtubeRequest || !lightbox.open) return;
      const mount = document.createElement('div');
      enlargedYouTube.replaceChildren(mount);
      youtubePlayer = new api.Player(mount, {
        width: '100%', height: '100%', videoId,
        playerVars: {
          autoplay: 1, mute: 1, playsinline: 1, start,
          controls: 0, disablekb: 1, loop: 1, playlist: videoId,
          rel: 0, iv_load_policy: 3, origin: location.origin
        },
        events: {
          onReady(event) {
            if (request !== youtubeRequest || !lightbox.open) return;
            const frame = event.target.getIframe();
            frame.tabIndex = -1;
            frame.title = button.dataset.videoTitle;
            frame.setAttribute('aria-hidden', 'true');
            event.target.mute();
            event.target.playVideo();
            youtubePlay.disabled = false;
            videoStatus.textContent = '';
          },
          onStateChange(event) {
            if (request !== youtubeRequest || !lightbox.open) return;
            youtubePlay.textContent = event.data === api.PlayerState.PLAYING ? 'Pause' : 'Play';
            if (event.data === api.PlayerState.PLAYING) videoStatus.textContent = '';
            if (event.data === api.PlayerState.ENDED) {
              event.target.seekTo(start, true);
              event.target.playVideo();
            }
          },
          onAutoplayBlocked() {
            if (request === youtubeRequest) videoStatus.textContent = 'Press Play to watch the video.';
          },
          onError() {
            if (request === youtubeRequest) videoStatus.textContent = 'The video could not load. Close and try again.';
          }
        }
      });
    } catch {
      if (request === youtubeRequest) videoStatus.textContent = 'The video could not load. Close and try again.';
    }
  });
});
youtubePlay.addEventListener('click', () => {
  if (!youtubePlayer) return;
  if (youtubePlayer.getPlayerState() === window.YT.PlayerState.PLAYING) youtubePlayer.pauseVideo();
  else youtubePlayer.playVideo();
});
enlargedVideo.addEventListener('playing', () => {
  videoStatus.textContent = '';
});
enlargedVideo.addEventListener('error', () => {
  if (lightbox.open) videoStatus.textContent = 'The video could not load. Close and try again.';
});
document.querySelector('#lightbox-close').addEventListener('click', () => lightbox.close());
lightbox.addEventListener('click', event => {
  const rect = lightbox.getBoundingClientRect();
  if (event.target === lightbox && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) lightbox.close();
});
lightbox.addEventListener('close', () => {
  enlargedVideo.pause();
  enlargedVideo.removeAttribute('src');
  enlargedVideo.load();
  ++youtubeRequest;
  youtubePlayer?.destroy();
  youtubePlayer = null;
  enlargedYouTube.replaceChildren();
  enlargedYouTube.hidden = true;
  youtubeControls.hidden = true;
  videoStatus.textContent = '';
  document.body.classList.remove('lightbox-open');
  videoTrigger?.focus({ preventScroll: true });
});

// Load the same Drive file on demand so content stays synchronized.
const slideViewer = document.querySelector('#research-slides-viewer');
const slidePlaceholder = document.querySelector('.slides-placeholder');
const viewSlidesButton = document.querySelector('#view-slides');
let slideViewerWidth = 0;

function fitSlideViewer() {
  if (!slideViewer || slideViewer.hidden) return;
  const width = slideViewer.clientWidth;
  if (!width || width === slideViewerWidth) return;
  slideViewerWidth = width;
  const style = getComputedStyle(slideViewer);
  const borders = parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
  const pageWidth = Math.min(Math.max(width - 32, 1), 800);
  slideViewer.style.height = `${pageWidth * 9 / 16 + borders}px`;
}

function openSlides(focus = false) {
  if (!slideViewer || !slidePlaceholder) return;
  slidePlaceholder.hidden = true;
  slideViewer.hidden = false;
  viewSlidesButton.setAttribute('aria-expanded', 'true');
  const frame = slideViewer.querySelector('iframe');
  if (!frame.hasAttribute('src')) frame.src = frame.dataset.src;
  fitSlideViewer();
  if (focus) frame.focus({ preventScroll: true });
}

viewSlidesButton?.addEventListener('click', () => openSlides(true));
document.querySelectorAll('a[href="#research-talk"]').forEach(link => {
  link.addEventListener('click', () => openSlides());
});
if (slideViewer && 'ResizeObserver' in window) {
  new ResizeObserver(fitSlideViewer).observe(slideViewer);
}
window.addEventListener('resize', fitSlideViewer);
