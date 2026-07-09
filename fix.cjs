const fs = require('fs');
let c = fs.readFileSync('src/App.jsx', 'utf8');
c = c.replace(/kids_female: \{ '2': 0, '4': 0, '6': 0, '8': 0, '10': 0, '12': 0 \}\r?\n\s*\},\r?\n\s*customItems: \[\{ name: '', quantity: 0 \}\];\r?\n\s*\}/g, `kids_female: { '2': 0, '4': 0, '6': 0, '8': 0, '10': 0, '12': 0 }\n      };\n    }\n    if (!loadedOrderInfo.customItems) loadedOrderInfo.customItems = [{ name: '', quantity: 0 }];`);
fs.writeFileSync('src/App.jsx', c);
