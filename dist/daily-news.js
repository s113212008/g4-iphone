let dailyNewsSnapshot = null;

function dailyNewsSection() {
  return `<section id="daily-news" aria-labelledby="daily-news-title">
    ${heading('daily-news', 'Daily news agent', '每日新聞 AI Agent', 'What’s new with iPhone?', 'iPhone 今日新聞追蹤')}
    <p class="sub">${t(
      'Checks Apple Newsroom and 9to5Mac daily at 8:00 a.m. Taiwan time for iPhone, iOS, AI and Apple financial news.',
      '每天早上 8:00（台灣時間）追蹤 Apple Newsroom 和 9to5Mac，篩選 iPhone、iOS、AI 與 Apple 財報相關新聞。')}</p>
    <div id="daily-news-content" aria-live="polite"></div>
  </section>`;
}

function renderDailyNews() {
  const box = document.getElementById('daily-news-content');
  if (!box) return;
  if (!dailyNewsSnapshot) {
    box.textContent = t('Loading headlines…', '載入新聞中…');
    return;
  }
  if (dailyNewsSnapshot.failed) {
    box.innerHTML = `<p>${t('Headlines could not load.', '暫時無法載入新聞。')}</p>
      <button type="button" id="daily-news-retry">${t('Try again','再試一次')}</button>`;
    document.getElementById('daily-news-retry').onclick = () => { dailyNewsSnapshot = null; renderDailyNews(); loadDailyNews(); };
    return;
  }
  const {checkedAt, stories, unavailable} = dailyNewsSnapshot;
  const checked = new Intl.DateTimeFormat(t('en-GB','zh-TW'), {
    timeZone: 'Asia/Taipei', dateStyle: 'medium', timeStyle: 'short',
  }).format(new Date(checkedAt));
  const headline = item => {
    const copy = item[lang] || item.en || item.zh;
    const language = item[lang] ? lang : item.en ? 'en' : 'zh';
    return `<li><time datetime="${esc(item.date)}">${esc(item.date)}</time>
      <a href="${esc(copy.url)}" lang="${language === 'zh' ? 'zh-Hant' : 'en'}">${esc(copy.title)}</a>
      <span class="daily-news-actions muted">${esc(item.source)}
        <button type="button" class="daily-news-copy" data-news-url="${esc(copy.url)}"
          aria-label="${esc(t('Copy article link','複製新聞連結') + ' · ' + copy.title)}">${t('Copy link','複製連結')}</button>
      </span></li>`;
  };
  box.innerHTML = `<div class="card daily-news-card">
    <p class="small muted">${t('Last checked', '最近查詢')} · ${esc(checked)} ${t('(Taiwan time)', '（台灣時間）')}</p>
    ${unavailable.length ? `<p class="small muted">${t('Some feeds could not be reached. Earlier headlines are still available.', '部分來源暫時無法取得，先前收錄的新聞仍可查看。')}</p>` : ''}
    ${stories.length ? `<ul class="daily-news-list">${stories.slice(0,6).map(headline).join('')}</ul>` :
      `<p>${t('No matching headlines are available yet.', '目前沒有符合主題的新聞。')}</p>`}
    ${stories.length > 6 ? `<details><summary>${t('Earlier headlines', '查看較早的新聞')}</summary>
      <ul class="daily-news-list">${stories.slice(6).map(headline).join('')}</ul></details>` : ''}
    <div id="daily-copy-fallback" hidden>
      <label for="daily-copy-url">${t('Select and copy this article link','選取並複製這個新聞連結')}</label>
      <input type="url" id="daily-copy-url" readonly>
    </div>
    <p class="small muted" id="daily-copy-status" role="status"></p>
  </div>`;
  box.onclick = async event => {
    const button = event.target.closest('[data-news-url]');
    if (!button) return;
    const fallback = box.querySelector('#daily-copy-fallback');
    try {
      await navigator.clipboard.writeText(button.dataset.newsUrl);
      fallback.hidden = true;
      box.querySelector('#daily-copy-status').textContent = t('Link copied.','已複製連結。');
    } catch {
      const input = fallback.querySelector('input');
      fallback.hidden = false;
      input.value = button.dataset.newsUrl;
      input.focus();
      input.select();
      box.querySelector('#daily-copy-status').textContent = '';
    }
  };
}

async function loadDailyNews() {
  try {
    const response = await fetch('./daily-news.json', {cache: 'no-cache'});
    if (!response.ok) throw new Error('News unavailable');
    dailyNewsSnapshot = await response.json();
  } catch {
    dailyNewsSnapshot = {failed: true};
  }
  renderDailyNews();
  renderDailyBriefArchive();
}
