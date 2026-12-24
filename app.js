(() => {
  const ALLOWED_RELEASE_OWNER = 'thomasjeon3-cyber';
  const ALLOWED_RELEASE_REPO = 'phoenix-snow-releases';
  const ALLOWED_DOWNLOAD_PREFIX = `/${ALLOWED_RELEASE_OWNER}/${ALLOWED_RELEASE_REPO}/releases/download/`;
  const ALLOWED_RELEASE_PAGE_PREFIX = `/${ALLOWED_RELEASE_OWNER}/${ALLOWED_RELEASE_REPO}/releases`;

  let currentSha256 = '';
  let currentVersionLabel = '';

  function isTrustedReleaseDownloadUrl(rawUrl) {
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
    try {
      const parsed = new URL(rawUrl);
      const pathLower = parsed.pathname.toLowerCase();
      return (
        parsed.protocol === 'https:' &&
        parsed.hostname.toLowerCase() === 'github.com' &&
        !pathLower.includes('..') &&
        pathLower.startsWith(ALLOWED_DOWNLOAD_PREFIX) &&
        pathLower.endsWith('.apk')
      );
    } catch {
      return false;
    }
  }

  function isTrustedReleasePageUrl(rawUrl) {
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
    try {
      const parsed = new URL(rawUrl);
      const host = parsed.hostname.toLowerCase();
      const pathLower = parsed.pathname.toLowerCase();
      if (parsed.protocol !== 'https:' || pathLower.includes('..')) return false;
      if (host === 'github.com' && pathLower.startsWith(ALLOWED_RELEASE_PAGE_PREFIX)) return true;
      return host === window.location.hostname.toLowerCase();
    } catch {
      return false;
    }
  }

  function formatBytes(bytes) {
    const num = Number(bytes);
    if (!Number.isFinite(num) || num <= 0) return '-';
    if (num >= 1024 * 1024) return (num / (1024 * 1024)).toFixed(1) + ' MB';
    return Math.round(num / 1024) + ' KB';
  }

  function showToast(message) {
    const toast = document.getElementById('status-toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.remove('hidden');
    window.clearTimeout(showToast._timer);
    showToast._timer = window.setTimeout(() => toast.classList.add('hidden'), 2600);
  }

  async function copyText(text, successMsg) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        showToast(successMsg);
        return;
      }
    } catch {
      // Fallback below
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast(successMsg);
    } catch {
      showToast('복사에 실패했습니다. 직접 선택해 복사해 주세요.');
    }
    document.body.removeChild(ta);
  }

  async function loadManifest() {
    try {
      const res = await fetch('./version.json?t=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();

      const versionEl = document.getElementById('version-name');
      const releasedEl = document.getElementById('released-at');
      const sizeEl = document.getElementById('apk-size');
      const notesEl = document.getElementById('release-notes');
      const downloadBtn = document.getElementById('download-btn');
      const releasePageBtn = document.getElementById('release-page-btn');
      const shaBox = document.getElementById('sha-box');
      const shaValue = document.getElementById('sha-value');

      currentVersionLabel = data.versionName ? 'v' + String(data.versionName) : '';
      versionEl.textContent = currentVersionLabel || '-';
      releasedEl.textContent = data.releasedAt ? String(data.releasedAt) : '-';
      sizeEl.textContent = formatBytes(data.apkSizeBytes);

      notesEl.textContent = '';
      const notes = Array.isArray(data.releaseNotes) ? data.releaseNotes.slice(0, 12) : [];
      if (notes.length === 0) {
        const li = document.createElement('li');
        li.textContent = '등록된 패치노트가 없습니다.';
        notesEl.appendChild(li);
      } else {
        for (const item of notes) {
          const li = document.createElement('li');
          li.textContent = String(item);
          notesEl.appendChild(li);
        }
      }

      if (isTrustedReleaseDownloadUrl(data.downloadUrl)) {
        downloadBtn.href = data.downloadUrl;
        downloadBtn.classList.remove('disabled');
        if (currentVersionLabel) {
          downloadBtn.textContent = `최신 APK 다운로드 (${currentVersionLabel})`;
        }
      } else {
        downloadBtn.textContent = '첫 릴리즈 준비 중…';
      }

      const ghUrl = isTrustedReleasePageUrl(data.githubReleaseUrl)
        ? data.githubReleaseUrl
        : isTrustedReleasePageUrl(data.releasePageUrl) && !data.releasePageUrl.startsWith(window.location.origin)
          ? data.releasePageUrl
          : null;

      if (ghUrl) {
        releasePageBtn.href = ghUrl;
        releasePageBtn.classList.remove('hidden');
      }

      if (typeof data.sha256 === 'string' && /^[0-9a-fA-F]{64}$/.test(data.sha256)) {
        currentSha256 = data.sha256.toLowerCase();
        shaValue.textContent = currentSha256;
        shaBox.classList.remove('hidden');
      }

      if (data.liveNotice && data.liveNotice.title && data.liveNotice.message) {
        const noticeEl = document.getElementById('live-notice');
        document.getElementById('notice-title').textContent = String(data.liveNotice.title);
        document.getElementById('notice-message').textContent = String(data.liveNotice.message);
        if (String(data.liveNotice.severity || '').toLowerCase() === 'warning') {
          noticeEl.classList.add('notice-warning');
        } else {
          noticeEl.classList.add('notice-info');
        }
        noticeEl.classList.remove('hidden');
      }
    } catch {
      document.getElementById('version-name').textContent = '불러오기 실패';
    }
  }

  document.getElementById('copy-sha-btn')?.addEventListener('click', () => {
    if (currentSha256) copyText(currentSha256, 'SHA-256 해시를 복사했습니다.');
  });

  document.getElementById('share-btn')?.addEventListener('click', async () => {
    const shareUrl = window.location.origin + window.location.pathname;
    const shareTitle = currentVersionLabel
      ? `휘닉스 스노우 ${currentVersionLabel} 앱 다운로드`
      : '휘닉스 스노우 Android 앱 다운로드';
    if (navigator.share) {
      try {
        await navigator.share({ title: shareTitle, url: shareUrl });
        return;
      } catch {
        // User canceled or unsupported; fallback to copy
      }
    }
    copyText(shareUrl, '배포 페이지 주소를 복사했습니다.');
  });

  loadManifest();
})();
