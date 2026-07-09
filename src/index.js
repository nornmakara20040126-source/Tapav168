/* global process */
import { onSchedule } from "firebase-functions/v2/scheduler";
import { getFirestore } from "firebase-admin/firestore";
import admin from "firebase-admin";

// Initialize Firebase Admin SDK
admin.initializeApp();

// ផ្ញើ Telegram ឲ្យបានត្រឹមត្រូវដោយប្រើ environment variables
const TELEGRAM_BOT_TOKEN = typeof process !== 'undefined' ? process.env.TELEGRAM_BOT_TOKEN : undefined;
const TELEGRAM_CHAT_ID = typeof process !== 'undefined' ? process.env.TELEGRAM_CHAT_ID : undefined;
const TELEGRAM_API_URL = TELEGRAM_BOT_TOKEN
  ? `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`
  : null;

export const dailyOrderReminder = onSchedule({
  schedule: "every day 08:00", // ដំណើរការស្វ័យប្រវត្តិរៀងរាល់ម៉ោង ៨ ព្រឹក
  timeZone: "Asia/Phnom_Penh", // ម៉ោងនៅកម្ពុជា
}, async () => {
  const db = getFirestore();

  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID || !TELEGRAM_API_URL) {
    const missing = [
      !TELEGRAM_BOT_TOKEN && 'TELEGRAM_BOT_TOKEN',
      !TELEGRAM_CHAT_ID && 'TELEGRAM_CHAT_ID',
    ].filter(Boolean).join(', ');
    console.error(`Missing required Telegram environment variables: ${missing}`);
    return;
  }

  // ទាញយក Order ទាំងអស់ដែលកំពុងស្ថិតក្នុងផលិតកម្ម (ប្រើ collectionGroup ដើម្បីទាញយកពី subcollection ទាំងអស់)
  const ordersSnapshot = await db.collectionGroup("orders")
    .where("orderInfo.status", "==", "production")
    .get();

  if (ordersSnapshot.empty) {
    console.log("មិនមានការកុម្ម៉ង់កំពុងផលិតទេថ្ងៃនេះ។");
    return;
  }

  let overdueOrders = [];
  let dueSoonOrders = [];
  let totalActive = 0;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  ordersSnapshot.forEach((doc) => {
    const order = doc.data();
    totalActive++;
    
    const deadlineStr = order.orderInfo?.deadline;
    if (deadlineStr) {
      const deadlineDate = new Date(`${deadlineStr}T00:00:00`);
      const diffTime = deadlineDate - today;
      const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

      if (diffDays < 0) {
        overdueOrders.push(order);
      } else if (diffDays >= 0 && diffDays <= 2) {
        dueSoonOrders.push(order);
      }
    }
  });

  // រៀបចំបញ្ជីឈ្មោះនិង PO សម្រាប់ផ្ញើ
  const overdueText = overdueOrders.length > 0 
    ? overdueOrders.map(o => `▪️ PO: <b>${o.orderInfo?.poNumber || 'N/A'}</b> (ភ្ញៀវ: ${o.orderInfo?.customer || 'N/A'})`).join('\n') 
    : "គ្មាន";

  const dueSoonText = dueSoonOrders.length > 0
    ? dueSoonOrders.map(o => `▪️ PO: <b>${o.orderInfo?.poNumber || 'N/A'}</b> (ភ្ញៀវ: ${o.orderInfo?.customer || 'N/A'})`).join('\n')
    : "គ្មាន";

  // បើមិនមាន Order ជិត Deadline ទេ មិនបាច់ផ្ញើសាររំខានទេ
  if (overdueOrders.length === 0 && dueSoonOrders.length === 0) {
    console.log("មិនមានការងារជិត/ហួស Deadline ទេ។");
    return;
  }

  // រៀបចំសារសម្រាប់ផ្ញើទៅ Telegram
  const message = `
📣 <b>ការរំលឹកស្វ័យប្រវត្តិប្រចាំថ្ងៃ</b>
━━━━━━━━━━━━━━━━━━━━
🧾 Order កំពុងផលិតសរុប: ${totalActive}

🚨 <b>ហួស Deadline (${overdueOrders.length}):</b>
${overdueText}

⚠️ <b>ជិតដល់ Deadline (0-2ថ្ងៃ) (${dueSoonOrders.length}):</b>
${dueSoonText}

<i>សូមចូលទៅកាន់ប្រព័ន្ធដើម្បីមើលព័ត៌មានលម្អិត និងជម្រុញការផលិត។</i>
  `.trim();

  try {
    const response = await fetch(TELEGRAM_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        chat_id: TELEGRAM_CHAT_ID, 
        text: message,
        parse_mode: "HTML"
      }),
    });
    
    const result = await response.json();
    console.log("Telegram API Response:", result.ok ? "ជោគជ័យ" : result.description);
  } catch (error) {
    console.error("បរាជ័យក្នុងការផ្ញើសារទៅ Telegram:", error);
  }
});