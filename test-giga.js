process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { randomUUID } from 'crypto';
import 'dotenv/config';

const key = process.env.GIGACHAT_AUTH_KEY;
console.log('Ключ найден:', key ? 'да (' + key.slice(0, 15) + '...)' : 'НЕТ ❌');
if (!key) { process.exit(1); }

// 1. Получаем токен
console.log('🔄 Получаю токен...');
const tokenRes = await fetch('https://ngw.devices.sberbank.ru:9443/api/v2/oauth', {
    method: 'POST',
    headers: {
        'Authorization': `Basic ${key}`,
        'RqUID': randomUUID(),
        'Content-Type': 'application/x-www-form-urlencoded',
        'Accept': 'application/json',
    },
    body: 'scope=GIGACHAT_API_PERS',
});
const tokenData = await tokenRes.json();
console.log('Статус:', tokenRes.status);
console.log('Токен:', tokenData.access_token ? 'получен ✅' : 'ошибка ❌ ' + JSON.stringify(tokenData));

if (!tokenData.access_token) { process.exit(1); }

// 2. Отправляем тестовый запрос
console.log('🤖 Спрашиваю GigaChat...');
const chatRes = await fetch('https://api.giga.chat/v1/chat/completions', {
    method: 'POST',
    headers: {
        'Authorization': `Bearer ${tokenData.access_token}`,
        'Content-Type': 'application/json',
        'RqUID': randomUUID(),
    },
    body: JSON.stringify({
        model: 'GigaChat',
        messages: [{ role: 'user', content: 'Скажи одно короткое приветствие от дяди Саши для племянника' }],
        temperature: 0.7,
        max_tokens: 100,
    }),
});
const chatData = await chatRes.json();
console.log('Ответ ИИ:', chatData.choices?.[0]?.message?.content || JSON.stringify(chatData));