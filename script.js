const SHEET_CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSCNPqtU26JWiVRWWdVvbjP1lUtIPhxl3IhOnb0xS1qgQvIE8iGQatHkoZknvFEgnUkYYsD5Mqqh-Vu/pub?output=csv';
const REFRESH_INTERVAL = 60000;

async function loadMenu() {
  try {
    const activeMenu = String(document.body.getAttribute('data-menu') || '1').trim().toLowerCase();
    const response = await fetch(`${SHEET_CSV_URL}&t=${new Date().getTime()}`);
    const csvText = await response.text();
    const allRows = parseCSV(csvText);

    let headerRowIndex = allRows.findIndex(r => r.some(cell => cell.trim().toLowerCase() === 'type'));
    if (headerRowIndex === -1) headerRowIndex = 0;

    const headers = (allRows[headerRowIndex] || []).map(h => h.replace(/^\uFEFF/, '').trim().toLowerCase());
    const menuColIndex = headers.findIndex(h => h === 'menu' || h.startsWith('menu'));
    const rows = allRows.slice(headerRowIndex + 1);

    const colEls = Array.from(document.querySelectorAll('.column'));
    const maxCols = colEls.length || 3;

    const categories = {};
    const images = {};
    for (let i = 1; i <= maxCols; i++) {
      images[i] = { top: [], middle: [], bottom: [] };
    }
    const headerItems = [];
    const footerItems = [];

    rows.forEach(row => {
      if (!row || row.every(cell => !cell.trim())) return;

      const type = (row[0] || '').trim().toLowerCase();
      const catName = (row[1] || '').trim();
      const itemOrUrl = (row[2] || '').trim();
      const desc = (row[3] || '').trim();
      const price = (row[4] || '').trim();
      const availRaw = (row[5] || '').trim().toLowerCase();
      const colRaw = parseInt((row[6] || '').trim(), 10);
      const pos = (row[7] || 'bottom').trim().toLowerCase();

      const rawMenuCell = menuColIndex !== -1 ? (row[menuColIndex] || '') : (row[8] || '');
      const rowMenuClean = String(rawMenuCell).trim().toLowerCase();

      if (type === 'header' || type === 'footer') {
        const bannerMenus = rowMenuClean ? rowMenuClean.split(/[,;|\s]+/).filter(Boolean) : ['all'];
        if (!bannerMenus.includes(activeMenu) && !bannerMenus.includes('all')) return;
      } else {
        if (!rowMenuClean) return;
        const rowMenus = rowMenuClean.split(/[,;|\s]+/).filter(Boolean);
        if (!rowMenus.includes(activeMenu) && !rowMenus.includes('all')) return;
      }

      const isAvailable = (availRaw === 'yes' || availRaw === 'true' || availRaw === '1' || (type === 'category' && availRaw === ''));
      if (!isAvailable) return;

      const validCol = (colRaw >= 1 && colRaw <= maxCols) ? colRaw : null;

      if (type === 'header') {
        const text = itemOrUrl || catName;
        if (text) headerItems.push({ title: text, description: desc });
      } else if (type === 'footer') {
        const text = itemOrUrl || catName;
        if (text) footerItems.push({ title: text, description: desc });
      } else if (type === 'category' && catName) {
        if (!categories[catName]) {
          categories[catName] = {
            name: catName,
            description: desc,
            column: validCol,
            items: []
          };
        } else {
          categories[catName].description = desc;
          if (validCol) categories[catName].column = validCol;
        }
      } else if ((type === 'item' || type === 'note') && catName && itemOrUrl) {
        if (!categories[catName]) {
          categories[catName] = {
            name: catName,
            description: '',
            column: validCol,
            items: []
          };
        } else if (!categories[catName].column && validCol) {
          categories[catName].column = validCol;
        }
        categories[catName].items.push({
          name: itemOrUrl,
          description: desc,
          price: type === 'note' ? '' : price
        });
      } else if (type === 'image' && itemOrUrl) {
        const targetCol = validCol || 1;
        const validPos = ['top', 'middle', 'bottom'].includes(pos) ? pos : 'bottom';
        images[targetCol][validPos].push(itemOrUrl);
      }
    });

    Object.values(categories).forEach(cat => {
      if (!cat.column) cat.column = 1;
    });

    renderBanner('header-banner', headerItems);
    renderBanner('footer-banner', footerItems);
    renderBoard(categories, images, maxCols);
  } catch (error) {
    console.error('Error loading menu data:', error);
  }
}

function appendFormattedText(container, text) {
  const regex = /\[color=([^\]]+)\]([\s\S]*?)\[\/color\]/gi;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      container.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
    }
    const span = document.createElement('span');
    const colorVal = match[1].trim();
    if (/^(#[0-9a-fA-F]{3,8}|[a-zA-Z]+|rgb\([0-9,\s]+\))$/.test(colorVal)) {
      span.style.color = colorVal;
    }
    span.textContent = match[2];
    container.appendChild(span);
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    container.appendChild(document.createTextNode(text.slice(lastIndex)));
  }
}

function renderBanner(elementId, items) {
  const bannerEl = document.getElementById(elementId);
  if (!bannerEl) return;
  bannerEl.innerHTML = '';

  if (items.length === 0) {
    bannerEl.style.display = 'none';
    return;
  }

  items.forEach((item, idx) => {
    if (idx > 0) {
      const sep = document.createElement('span');
      sep.className = 'banner-separator';
      sep.textContent = '•';
      bannerEl.appendChild(sep);
    }

    const titleSpan = document.createElement('span');
    titleSpan.className = 'banner-title';
    appendFormattedText(titleSpan, item.title);
    bannerEl.appendChild(titleSpan);

    if (item.description) {
      const subSpan = document.createElement('span');
      subSpan.className = 'banner-sub';
      appendFormattedText(subSpan, item.description);
      bannerEl.appendChild(subSpan);
    }
  });

  bannerEl.style.display = 'flex';
}

function renderBoard(categories, images, maxCols) {
  for (let colNum = 1; colNum <= maxCols; colNum++) {
    const colEl = document.getElementById(`col-${colNum}`);
    if (!colEl) continue;
    colEl.innerHTML = '';

    if (images[colNum].top.length > 0) {
      colEl.appendChild(createImageGroup(images[colNum].top, 'slot-top'));
    }

    const colCategories = Object.values(categories).filter(c => c.column === colNum);
    const midIndex = Math.ceil(colCategories.length / 2);

    colCategories.forEach((cat, idx) => {
      if (idx === midIndex && images[colNum].middle.length > 0) {
        colEl.appendChild(createImageGroup(images[colNum].middle, 'slot-middle'));
      }
      colEl.appendChild(createCategoryEl(cat));
    });

    if (colCategories.length <= 1 && images[colNum].middle.length > 0) {
      colEl.appendChild(createImageGroup(images[colNum].middle, 'slot-middle'));
    }

    if (images[colNum].bottom.length > 0) {
      colEl.appendChild(createImageGroup(images[colNum].bottom, 'slot-bottom'));
    }
  }
}

function appendMultilineDescription(container, text, className) {
  const descEl = document.createElement('div');
  descEl.className = className;
  text.split(/\r?\n/).forEach(line => {
    const lineEl = document.createElement('div');
    lineEl.className = 'desc-line';
    appendFormattedText(lineEl, line);
    descEl.appendChild(lineEl);
  });
  container.appendChild(descEl);
}

function createCategoryEl(cat) {
  const catBlock = document.createElement('div');
  catBlock.className = 'category-block';

  const header = document.createElement('div');
  header.className = 'category-header';

  const title = document.createElement('div');
  title.className = 'category-title';
  title.textContent = cat.name;
  header.appendChild(title);

  if (cat.description) {
    appendMultilineDescription(header, cat.description, 'category-description');
  }

  catBlock.appendChild(header);

  cat.items.forEach(item => {
    const itemEl = document.createElement('div');
    itemEl.className = 'menu-item';

    const itemHeader = document.createElement('div');
    itemHeader.className = 'item-header';

    const nameEl = document.createElement('span');
    nameEl.className = 'item-name';
    nameEl.textContent = item.name;

    itemHeader.appendChild(nameEl);

    if (item.price) {
      const priceEl = document.createElement('span');
      priceEl.className = 'item-price';
      priceEl.textContent = item.price;
      itemHeader.appendChild(priceEl);
    }

    itemEl.appendChild(itemHeader);

    if (item.description) {
      appendMultilineDescription(itemEl, item.description, 'item-description');
    }

    catBlock.appendChild(itemEl);
  });

  return catBlock;
}

function createImageGroup(urls, slotClass) {
  const group = document.createElement('div');
  group.className = `image-group ${slotClass} ${urls.length > 1 ? 'two-up' : ''}`;
  urls.forEach(url => {
    const box = document.createElement('div');
    box.className = 'menu-image-box';
    const img = document.createElement('img');
    img.src = url;
    img.alt = '';
    box.appendChild(img);
    group.appendChild(box);
  });
  return group;
}

function parseCSV(str) {
  const arr = [];
  let quote = false;
  const CR = String.fromCharCode(13);
  const LF = String.fromCharCode(10);
  for (let row = 0, col = 0, c = 0; c < str.length; c++) {
    let cc = str[c], nc = str[c + 1];
    arr[row] = arr[row] || [];
    arr[row][col] = arr[row][col] || '';
    if (cc == '"' && quote && nc == '"') { arr[row][col] += cc; ++c; continue; }
    if (cc == '"') { quote = !quote; continue; }
    if (cc == ',' && !quote) { ++col; continue; }
    if (cc == CR && nc == LF && !quote) { ++row; col = 0; ++c; continue; }
    if (cc == LF && !quote) { ++row; col = 0; continue; }
    if (cc == CR && !quote) { ++row; col = 0; continue; }
    arr[row][col] += cc;
  }
  return arr;
}

loadMenu();
setInterval(loadMenu, REFRESH_INTERVAL);
