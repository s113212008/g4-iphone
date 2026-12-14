const discussion = [];
let generatedBrief = null;
let briefType = 'weekly';
let selectedBriefTime = '';
let reminder = {day:'MO', time:'09:00'};
try {
  const saved = JSON.parse(localStorage.getItem('g4-report-reminder'));
  if (saved && /^(MO|TU|WE|TH|FR|SA|SU)$/.test(saved.day) && /^\d\d:\d\d$/.test(saved.time)) reminder = saved;
} catch {}

const agentSamples = [
  ['What happened in 2026 Q2?', '2026 Q2 有什麼趨勢？'],
  ['How much of Apple’s revenue comes from iPhone?', 'iPhone 占 Apple 營收多少？'],
  ['What are the main supply-chain risks?', '主要的供應鏈風險是什麼？'],
  ['What’s in the latest news?', '最近有什麼新聞？'],
];
const briefTypes = {weekly:['7-day iPhone briefing','iPhone 七日新聞簡報'], financial:['Financial snapshot','財務摘要'], model:['Business model & risks','商業模式與風險']};
const weekdays = [['MO','Monday','週一'],['TU','Tuesday','週二'],['WE','Wednesday','週三'],['TH','Thursday','週四'],['FR','Friday','週五'],['SA','Saturday','週六'],['SU','Sunday','週日']];

function agentWorkspace() {
  return `<div class="agent-workspace">
    <article class="card agent-chat">
      <h3>${t('Project Q&A','專題問答')}</h3>
      <p class="muted">${t('Ask about the financial KPIs, 24 selected articles, nine business model blocks, or sources in the daily news feed.',
        '可以問財務指標、24 則精選新聞、商業模式九宮格，或每日新聞收錄的報導。')}</p>
      <div class="agent-prompts" aria-label="${t('Example questions','範例問題')}">${agentSamples.map((question,i)=>
        `<button type="button" data-agent-question="${i}">${esc(pair(question))}</button>`).join('')}</div>
      <div id="project-chat-log" class="agent-chat-log" role="log" aria-label="${t('Conversation','問答紀錄')}" aria-live="polite"></div>
      <form id="project-chat-form" class="agent-chat-form">
        <input id="project-question" type="text" maxlength="240" required autocomplete="off" aria-label="${t('Your question','你的問題')}" placeholder="${esc(t('e.g. What changed in 2026 Q2?','例如 2026 年第二季有什麼變化？'))}">
        <button class="agent-run" type="submit">${t('Send','送出')}</button>
      </form>
      <p class="small muted">${t('Answers are assembled from the project’s sources by topic and period.', '回答依問題的主題及期間，從小組資料與來源整理。')}</p>
    </article>
    <article class="card agent-brief">
      <h3>${t('Reports & reminders','報告與提醒')}</h3>
      <label class="field" for="brief-kind">${t('Report type','報告類型')}</label>
      <select id="brief-kind">${Object.entries(briefTypes).map(([id,label])=>`<option value="${id}" ${id===briefType?'selected':''}>${pair(label)}</option>`).join('')}</select>
      <button class="agent-run" type="button" id="brief-generate">${t('Generate report now','立即產生報告')}</button>
      <div id="brief-preview" class="brief-preview" aria-live="polite"></div>
      <details class="brief-reminder">
        <summary>${t('Weekly calendar reminder','設定每週行事曆提醒')}</summary>
        <form id="brief-reminder-form">
          <div class="agent-reminder-fields">
            <label>${t('Day','星期')}<select name="day">${weekdays.map(([id,en,zh])=>`<option value="${id}" ${id===reminder.day?'selected':''}>${t(en,zh)}</option>`).join('')}</select></label>
            <label>${t('Time (Taiwan)','台灣時間')}<input name="time" type="time" value="${esc(reminder.time)}" required></label>
          </div>
          <button type="submit">${t('Save and download calendar reminder','儲存並下載行事曆提醒')}</button>
          <p class="small muted" id="reminder-status" role="status">${t('Import the calendar file to receive reminders on your device.', '匯入行事曆檔後，裝置就能依你選定的時間提醒。')}</p>
        </form>
      </details>
    </article>
  </div>
  <details class="card agent-daily-archive" open>
    <summary>${t('Daily reports archive','每日排程報告紀錄')}</summary>
    <p class="small muted">${t('The news agent runs daily at 08:00 Taiwan time. Each report records its execution time and seven-day coverage window.',
      '新聞 Agent 每天台灣時間 08:00 執行。每份報告保留執行時間及涵蓋的七天期間。')}</p>
    <div id="daily-brief-archive"></div>
  </details>`;
}

function newsLinkForAgent(story) {
  const item = story[lang] || story.en || story.zh;
  return `<li><a href="${esc(item.url)}">${esc(item.title)}</a> <span class="small muted">· ${esc(story.source)} · ${esc(story.date)}</span></li>`;
}

function answerProjectQuestion(question) {
  const lower = question.normalize('NFKC').toLowerCase();
  const quarter = lower.match(/\b(20\d{2})\s*(?:年\s*)?(?:q\s*([1-4])|第?\s*([一二三四1234])\s*季)/i);
  if (quarter) {
    const q = quarter[2] || ({'一':1,'二':2,'三':3,'四':4}[quarter[3]] || quarter[3]);
    const index = QUARTERS.indexOf(`${quarter[1]} Q${q}`);
    if (index < 0) return `<p>${t('The quarterly dataset covers calendar 2025 Q1 through 2026 Q4 (partial).','季度資料涵蓋 2025 Q1 至 2026 Q4，末季資料未完整。')}</p>`;
    const [en,zh,summaryEn,summaryZh,impactEn,impactZh,refs] = QUARTER_INSIGHTS[index];
    return `<h4>${QUARTERS[index]} · ${t(en,zh)}</h4><p>${t(summaryEn,summaryZh)}</p><p>${t(impactEn,impactZh)}</p>
      <ul>${refs.map(i=>`<li>${sourceLink(i)}</li>`).join('')}</ul>`;
  }
  if (/latest|recent|today|最近|最新|今日|這週/.test(lower)) {
    const reports = dailyNewsSnapshot?.stories?.slice(0,4) || [];
    return reports.length ? `<p>${t('Latest headlines in our monitored feeds','目前收錄的最新新聞')}</p><ul>${reports.map(newsLinkForAgent).join('')}</ul>`
      : `<p>${t('Headlines are unavailable right now.','目前無法取得最新新聞。')} <a href="#daily-news">${t('Go to the daily feed','前往每日新聞')}</a></p>`;
  }
  const year = Number(lower.match(/20\d{2}/)?.[0] || IPhoneAgent.periods[0]);
  if (/revenue|sales share|margin|profit|kpi|營收|毛利|利潤|獲利|占比|財報/.test(lower)) {
    if (IPhoneAgent.periods.includes(year)) return agentResult(IPhoneAgent.analyze(year, /margin|profit|毛利|獲利|利潤/.test(lower) ? 'margin' : 'revenue'),true);
    return `<p>${t('Year-over-year comparisons are available for FY2025 and FY2026.','目前可做 FY2025 和 FY2026 的前後年比較。')} <a href="#kpi">${t('View the KPI data','查看 KPI 資料')}</a></p>`;
  }
  const match = BLOCKS.find(block=>block.name.some(label=>lower.includes(label.toLowerCase())));
  const block = match || (/suppl|risk|tariff|chip|供應|風險|關稅|晶片|成本/.test(lower) ? BLOCKS[7] :
    /strategy|product|策略|產品/.test(lower) ? BLOCKS[3] : /\bai\b|人工智慧|apple intelligence|siri/.test(lower) ? BLOCKS[1] : null);
  if (block) return `<h4>${pair(block.name)}</h4><p>${pair(block.detail)}</p><ul>${block.refs.map(i=>`<li>${sourceLink(i)}</li>`).join('') || `<li><a href="${SOURCES[1][2]}">Apple FY2025 Form 10-K</a></li>`}</ul>`;
  if (/bmc|business model|商業模式|九宮格/.test(lower)) return `<ul>${BLOCKS.map(block=>`<li><strong>${pair(block.name)}</strong> · ${pair(block.brief)}</li>`).join('')}</ul><a href="#bmc">${t('Explore all nine blocks','查看完整九宮格')}</a>`;
  return `<p>${t('I could not match that to a project source. Try a fiscal year, a quarter such as 2026 Q2, a business model block, or recent news.',
    '目前找不到對應的專題資料。可以試著指定會計年度、季度（例如 2026 Q2）、商業模式項目或問最新新聞。')}</p>`;
}

function renderProjectDiscussion() {
  const log = document.getElementById('project-chat-log');
  log.innerHTML = `<div class="chat-message chat-answer"><strong>${t('Project assistant','專題助理')}</strong><p>${t('Choose an example or ask your own question.','點上方範例，或輸入你自己的問題。')}</p></div>`
    + discussion.map(question=>`<div class="chat-message chat-question"><strong>${t('You','你')}</strong><p>${esc(question)}</p></div>
      <div class="chat-message chat-answer"><strong>${t('Project assistant','專題助理')}</strong>${answerProjectQuestion(question)}</div>`).join('');
  log.scrollTop = log.scrollHeight;
}

const reportDate = value => new Intl.DateTimeFormat(t('en-GB','zh-TW'), {
  timeZone:'Asia/Taipei', dateStyle:'medium', timeStyle:'short',
}).format(new Date(value));

function renderNewsReport(report) {
  const entries = report.stories || [];
  return `<p class="small muted">${t('Run time (Taiwan)', '執行時間（台灣）')} · ${reportDate(report.executedAt)}<br>
    ${t('Coverage', '涵蓋期間')} · ${esc(report.from)} – ${esc(report.to)}</p>
    ${report.unavailable?.length ? `<p class="small muted">${t('Some feeds were unreachable during this run.', '本次部分來源無法連線。')}</p>` : ''}
    ${entries.length ? `<ul>${entries.map(newsLinkForAgent).join('')}</ul>` : `<p>${t('No matching headlines in this period.', '本期間沒有收錄符合主題的新聞。')}</p>`}`;
}

function renderDailyBriefArchive() {
  const area = document.getElementById('daily-brief-archive');
  if (!area) return;
  const reports = dailyNewsSnapshot?.reports || [];
  if (!reports.length) {
    area.textContent = dailyNewsSnapshot ? t('No daily reports are available.', '目前沒有可讀取的每日報告。') : t('Loading reports…','載入報告中…');
    return;
  }
  const selected = reports.find(x=>x.executedAt===selectedBriefTime) || reports[0];
  area.innerHTML = `<label class="field" for="daily-brief-date">${t('Report date','報告日期')}</label>
    <select id="daily-brief-date">${reports.map(x=>`<option value="${esc(x.executedAt)}" ${x.executedAt===selected.executedAt?'selected':''}>${reportDate(x.executedAt)}</option>`).join('')}</select>
    ${renderNewsReport(selected)}`;
  document.getElementById('daily-brief-date').onchange = event => { selectedBriefTime = event.target.value; renderDailyBriefArchive(); document.getElementById('daily-brief-date').focus(); };
}

function showGeneratedBrief() {
  const area = document.getElementById('brief-preview');
  if (!generatedBrief) { area.textContent = t('Choose a type to create an on-demand report.', '選擇類型後即可產生本次報告。'); return; }
  const {type, timestamp, newsReport} = generatedBrief;
  const year = IPhoneAgent.periods[0];
  let body;
  if (type === 'weekly') body = newsReport ? renderNewsReport(newsReport) : `<p>${t('The news snapshot is unavailable right now.','目前無法讀取每日新聞。')}</p>`;
  else if (type === 'financial') body = agentResult(IPhoneAgent.analyze(year,'margin'), true);
  else body = [BLOCKS[3],BLOCKS[8],BLOCKS[7]].map(block=>`<h4>${pair(block.name)}</h4><p>${pair(block.detail)}</p>`).join('') + `<a href="#bmc">${t('View sources in the BMC','到商業模式九宮格查來源')}</a>`;
  area.innerHTML = `<h4>${pair(briefTypes[type])}</h4><p class="small muted">${t('Generated (Taiwan)', '產生時間（台灣）')} · ${reportDate(timestamp)}</p>${body}`;
}

function downloadReportReminder(event) {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const day = String(data.get('day'));
  const time = String(data.get('time'));
  if (!weekdays.some(x=>x[0]===day) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return;
  reminder = {day,time};
  try { localStorage.setItem('g4-report-reminder',JSON.stringify(reminder)); } catch {}
  const now = new Date();
  const taipei = new Date(now.getTime() + 8*3600000);
  const weekday = (taipei.getUTCDay()+6)%7;
  const [hour, minute] = time.split(':').map(Number);
  const days = (weekdays.findIndex(x=>x[0]===day)-weekday+7)%7;
  taipei.setUTCHours(hour, minute, 0, 0);
  taipei.setUTCDate(taipei.getUTCDate()+days+(days===0 && taipei.getTime()<=now.getTime()+8*3600000 ? 7 : 0));
  const stamp = date=>date.toISOString().replace(/[-:]|\.\d{3}/g,'');
  const start = stamp(new Date(taipei.getTime()-8*3600000));
  const ics = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//G4//iPhone Reports//EN','BEGIN:VEVENT',
    `UID:g4-iphone-${day}-${time.replace(':','')}@g4-reports`,`DTSTAMP:${stamp(now)}`,`DTSTART:${start}`,`RRULE:FREQ=WEEKLY;BYDAY=${day}`,
    'SUMMARY:G4 iPhone research report',`URL:${location.origin}${location.pathname}#agent`,
    'BEGIN:VALARM','TRIGGER:-PT0M','ACTION:DISPLAY','DESCRIPTION:Open the G4 iPhone research report','END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n');
  const href = URL.createObjectURL(new Blob([ics], {type:'text/calendar;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = href;
  link.download = 'g4-report-reminder.ics';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(href),1000);
  document.getElementById('reminder-status').textContent = t('Calendar file downloaded. Open it to add the reminder.', '已下載行事曆檔，開啟檔案即可加入提醒。');
}

function bindProjectAgent() {
  const form = document.getElementById('project-chat-form');
  const field = document.getElementById('project-question');
  form.onsubmit = event => {
    event.preventDefault();
    const question = field.value.trim();
    if (!question) return;
    discussion.push(question);
    field.value = '';
    renderProjectDiscussion();
  };
  document.querySelectorAll('[data-agent-question]').forEach(button => button.onclick = () => {
    field.value = pair(agentSamples[Number(button.dataset.agentQuestion)]);
    form.requestSubmit();
    field.focus();
  });
  document.getElementById('brief-kind').onchange = event => { briefType = event.target.value; };
  document.getElementById('brief-generate').onclick = () => {
    generatedBrief = {type:briefType, timestamp:new Date(), newsReport:dailyNewsSnapshot?.reports?.[0]};
    showGeneratedBrief();
  };
  document.getElementById('brief-reminder-form').onsubmit = downloadReportReminder;
  renderProjectDiscussion();
  showGeneratedBrief();
  renderDailyBriefArchive();
}
