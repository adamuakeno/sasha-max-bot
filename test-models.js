process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
import { randomUUID } from 'crypto';
import 'dotenv/config';

const key = process.env.GIGACHAT_AUTH_KEY;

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
console.log('Токен:', tokenData.access_token ? 'получен ✅' : 'ошибка ❌');

if (!tokenData.access_token) { process.exit(1); }

// 2. Получаем список моделей
console.log('📋 Получаю список моделей...');
const modelsRes = await fetch('https://api.giga.chat/v1/models', {
    method: 'GET',
    headers: {
        'Authorization': `Bearer ${tokenData.access_token}`,
        'Accept': 'application/json',
        'RqUID': randomUUID(),
    },
});
const modelsData = await modelsRes.json();
console.log('Модели:', JSON.stringify(modelsData, null, 2));