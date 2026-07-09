const fs = require('fs');
const f = 'd:/TapaveSystem1/tshirt-system/src/App.jsx';
let c = fs.readFileSync(f, 'utf8');

c = c.replace(/male:\s*\{\s*'S': 0,\s*'M': 0,\s*'L': 0,\s*'XL': 0,\s*'XXL': 0,\s*'XXXL': 0\s*\}/g, "male: { 'XS': 0, 'S': 0, 'M': 0, 'L': 0, 'XL': 0, 'XXL': 0, 'XXXL': 0 }");

c = c.replace(/female:\s*\{\s*'S': 0,\s*'M': 0,\s*'L': 0,\s*'XL': 0,\s*'XXL': 0,\s*'XXXL': 0\s*\}/g, "female: { 'XS': 0, 'S': 0, 'M': 0, 'L': 0, 'XL': 0, 'XXL': 0, 'XXXL': 0 }");

fs.writeFileSync(f, c);
