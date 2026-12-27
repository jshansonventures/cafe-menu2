const SHEET_CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSCNPqtU26JWiVRWWdVvbjP1lUtIPhxl3IhOnb0xS1qgQvIE8iGQatHkoZknvFEgnUkYYsD5Mqqh-Vu/pub?output=csv';
const REFRESH_INTERVAL = 60000;

async function loadMenu() {
  try {
    const response = await fetch(`${SHEET_CSV_URL}&t=${new Date().getTime()}`);
    const csvText = await response.text();
    const rows = parseCSV(csvText).slice(1);

    const categories = {};
    const images = { 
      1: { top: [], middle: [], bottom: [] }, 
      2: { top: [], middle: [], bottom: [] }, 
      3: { top: [], middle: [], bottom: [] } 
    };

    rows.forEach(row => {
      const type = (row[0] || '').trim().toLowerCase();
      const catName = (row[1] || '').trim();
      const itemOrUrl = (row[2] || '').trim();
      const desc = (row[3] || '').trim();
      const price = (row[4] || '').trim();
      const availRaw = (row[5] || '').trim().toLowerCase();
      const colRaw = parseInt((row[6] || '').trim(), 10);
      const pos = (row[7] || 'bottom').trim().toLowerCase();

      const isAvailable = (availRaw === 'yes' || availRaw === 'true' || availRaw === '1' || (type === 'category' && availRaw === ''));
      if (!isAvailable) return;

      if (type === 'category' && catName) {
        if (!categories[catName]) {
          categories[catName] = {
            name: catName,
            description: desc,
            column: [1, 2, 3].includes(colRaw) ? colRaw : null,
            items: []
          };
        } else {
          categories[catName].description = desc;
          if ([1, 2, 3].includes(colRaw)) {
            categories[catName].column = colRaw;
          }
        }
      } else if ((type === 'item' || type === 'note') && catName && itemOrUrl) {
        if (!categories[catName]) {
          categories[catName] = { 
            name: catName, 
            description: '', 
            column: [1, 2, 3].includes(colRaw) ? colRaw : null, 
            items: [] 
          };
        } else if (!categories[catName].column && [1, 2, 3].includes(colRaw)) {
          categories[catName].column = colRaw;
        }
        categories[catName].items.push({ 
          name: itemOrUrl, 
          description: desc, 
          price: type === 'note' ? '' : price 
        });
      } else if (type === 'image' && itemOrUrl) {
        const validCol = [1, 2, 3].includes(colRaw) ? colRaw : 1;
        const validPos = ['top', 'middle', 'bottom'].includes(pos) ? pos : 'bottom';
        images[validCol][validPos].push(itemOrUrl);
      }
    });

    Object.values(categories).forEach(cat => {
      if (!cat.column) cat.column = 1;
    });

    renderBoard(categories, images);
  } catch (error) {
    console.error('Error loading menu data:', error);
  }
}

function renderBoard(categories, images) {
  [1, 2, 3].forEach(colNum => {
    const colEl = document.getElementById(`col-${colNum}`);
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
  });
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
    const desc = document.createElement('div');
    desc.className = 'category-description';
    desc.textContent = cat.description;
    header.appendChild(desc);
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
      const descEl = document.createElement('div');
      descEl.className = 'item-description';
      descEl.textContent = item.description;
      itemEl.appendChild(descEl);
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
