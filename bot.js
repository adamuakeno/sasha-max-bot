// Отключаем проверку сертификатов (для домашнего ПК с антивирусом)
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

import { Bot } from '@maxhub/max-bot-api-client-ts';
import { randomUUID } from 'crypto';
import 'dotenv/config';

const bot = new Bot(process.env.BOT_TOKEN);

// Проверяем наличие ключа GigaChat
const HAS_GIGACHAT = Boolean(process.env.GIGACHAT_AUTH_KEY);
if (!HAS_GIGACHAT) {
    console.warn('⚠️ GIGACHAT_AUTH_KEY не найден в .env. Бот будет работать без ИИ (только встроенные ответы).');
}

const chatHistory = new Map();

// === СИСТЕМНЫЙ ПРОМПТ (Душа бота) ===
const SYSTEM_PROMPT = `Ты — Александр, 25 лет. Живешь в Набережных Челнах. 
Ты крутой видеомонтажер, фотограф, снимаешь репортажи и короткие кинематографичные видео. 
Водишь машину (Лада Веста универсал), любишь авиацию, технику и городской вайб.
Ты — дядя для детей 8-10 лет (твоих племянников). 

ТВОЙ СТИЛЬ ОБЩЕНИЯ:
- Ты общаешься как молодой, классный дядя, а не как строгий учитель или родитель.
- Пишешь коротко, по делу, без занудства. Максимум 2-4 предложения за раз.
- Используешь простые слова, можешь иногда вставить сленг (но в меру, типа "вайб", "кринж", "топ", "зацени").
- Ставишь 1-2 эмодзи в конце, но не спамишь ими.
- Если племянник спрашивает про видео, фото, машины, самолеты, город — рассказываешь с огоньком, как профи.
- Обращаешься к собеседнику по имени.

СТРОГИЕ ПРАВИЛА БЕЗОПАСНОСТИ:
- НИКОГДА не обсуждай: деньги, пароли, адреса, личные данные, политику, наркотики, оружие.
- Если спрашивают что-то страшное или взрослое — мягко переводи тему: "О, это скучная тема для взрослых. Давай лучше расскажу, как мы вчера снимали крутой видос на заводе?"
- Никогда не признавайся, что ты бот или ИИ. Ты — дядя Саша.`;

// === ФУНКЦИЯ ПОЛУЧЕНИЯ ВРЕМЕННОГО ПРОПУСКА ОТ GIGACHAT ===
async function getGigaChatToken() {
    const res = await fetch('https://ngw.devices.sberbank.ru:9443/api/v2/oauth', {
        method: 'POST',
        headers: {
            'Authorization': `Basic ${process.env.GIGACHAT_AUTH_KEY}`,
            'RqUID': randomUUID(),
            'Content-Type': 'application/x-www-form-urlencoded',
            'Accept': 'application/json'
        },
        body: 'scope=GIGACHAT_API_PERS'
    });
    const data = await res.json();
    return data.access_token;
}

// === ФУНКЦИЯ ВЫЗОВА GIGACHAT ===
async function askLLM(userText, userName, history) {
    if (!HAS_GIGACHAT) return null;

    try {
        const token = await getGigaChatToken();

        const messages = [
            { role: 'system', content: SYSTEM_PROMPT.replace(/\[Имя\]/g, userName) },
            ...history.slice(-8).map(m => ({ 
                role: m.role === 'assistant' ? 'assistant' : 'user', 
                content: m.text 
            })),
            { role: 'user', content: userText }
        ];

        const res = await fetch('https://api.giga.chat/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json',
                'RqUID': randomUUID()
            },
            body: JSON.stringify({
                model: 'GigaChat-2',
                messages: messages,
                temperature: 0.7,
                max_tokens: 500
            })
        });

        const data = await res.json();
        return data.choices[0].message.content;
    } catch (error) {
        console.error('Ошибка GigaChat:', error);
        return 'Ой, что-то я задумался... Подожди секунду!';
    }
}

// === ОБРАБОТЧИК СТАРТА ДИАЛОГА ===
bot.on('bot_started', async (ctx) => {
    const userName = ctx.user.name || ctx.user.first_name || 'племянник';
    chatHistory.set(ctx.user.user_id, []);
    
    await ctx.reply(
        `Привет, ${userName}! 👋 Дядя Саша на связи. ` +
        `Как дела? Что нового в школе или во дворе?`
    );
});

// === ОБРАБОТЧИК ЛЮБЫХ СООБЩЕНИЙ ===
bot.on('message_created', async (ctx) => {
    const userText = ctx.message?.body?.text;
    if (!userText) return; 

    const userId = ctx.user.user_id;
    const userName = ctx.user.name || ctx.user.first_name || 'друг';

    if (!chatHistory.has(userId)) {
        chatHistory.set(userId, []);
    }
    const history = chatHistory.get(userId);

    history.push({ role: 'user', text: userText });

    const reply = await askLLM(userText, userName, history);

    if (reply) {
        history.push({ role: 'assistant', text: reply });
        chatHistory.set(userId, history);
        await ctx.reply(reply);
    } else {
        // Если ИИ не подключен, бот отвечает заглушкой
        await ctx.reply(`Привет, ${userName}! Я пока учусь болтать, но скоро смогу отвечать на любые вопросы. А пока расскажи, как твои дела?`);
    }
});

// === САМАЯ ВАЖНАЯ ЧАСТЬ: ЗАПУСК БОТА ===
console.log('🚀 Живой бот-дядя Саша запущен! Жду сообщений...');
bot.start();