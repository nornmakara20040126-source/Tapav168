const https = require('https');
function get(url) {
  return new Promise(r => {
    https.get(url, res => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => r(d));
    }).on('error', () => r(''));
  });
}
(async () => {
  const html = await get('https://tapav168.vercel.app/');
  const match = html.match(/src="(\/assets\/index-[^"]+\.js)"/);
  if (match) {
    const jsUrl = 'https://tapav168.vercel.app' + match[1];
    console.log('JS:', jsUrl);
    const js = await get(jsUrl);
    
    const appIds = [...new Set(js.match(/appId:"([^"]+)"/g))];
    console.log('appIds:', appIds);
    
    const globalMatch = js.match(/__app_id\s*[=:]\s*"([^"]+)"/);
    console.log('__app_id:', globalMatch ? globalMatch[1] : 'none');

    // Also look for bolt project ids or anything like that assigned to rawAppId
    const rawAppIdMatch = js.match(/rawAppId\s*=\s*"([^"]+)"/);
    console.log('rawAppId inline:', rawAppIdMatch ? rawAppIdMatch[1] : 'none');
  } else {
    console.log('No match', html.substring(0, 500));
  }
})();
