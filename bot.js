// Отключаем проверку сертификатов (для домашнего ПК с антивирусом)
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

import { Bot } from '@maxhub/max-bot-api-client-ts';
import { randomUUID } from 'crypto';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import 'dotenv/config';
import express from 'express';

const bot = new Bot(process.env.BOT_TOKEN);

// === НАСТРОЙКИ ===
const HAS_GIGACHAT = Boolean(process.env.GIGACHAT_AUTH_KEY);
const ADMIN_ID = process.env.ADMIN_USER_ID ? parseInt(process.env.ADMIN_USER_ID) : null;

if (!HAS_GIGACHAT) console.warn('⚠️ GIGACHAT_AUTH_KEY не найден. Бот будет работать без ИИ.');
if (!ADMIN_ID) console.warn('⚠️ ADMIN_USER_ID не задан. Режим ассистента для тебя не будет работать.');

// === ЗАГРУЗКА ДАННЫХ О СЕМЬЕ ===
const familyData = JSON.parse(readFileSync('./family-data.json', 'utf-8'));
const { uncle, family } = familyData;

// === ЗАГРУЗКА ИСТОРИИ ПЕРЕПИСКИ (для MAX-бота) ===
const HISTORY_FILE = './chat-history.json';
let chatHistory = {};

if (existsSync(HISTORY_FILE)) {
    try {
        chatHistory = JSON.parse(readFileSync(HISTORY_FILE, 'utf-8'));
        console.log('📂 История переписки загружена');
    } catch (e) {
        console.error('Ошибка загрузки истории:', e.message);
        chatHistory = {};
    }
}

function saveHistory() {
    try {
        writeFileSync(HISTORY_FILE, JSON.stringify(chatHistory, null, 2));
    } catch (e) {
        console.error('Ошибка сохранения истории:', e.message);
    }
}

// === ПРОМПТ 1: ДЯДЯ САША (Для детей в MAX) ===
const KID_PROMPT = `Ты — дядя Саша, 36 лет, живёшь в Набережных Челнах. Ты видеограф, фотограф, преподаватель IT. У тебя славянско-татарские корни, ты позитивный и простой.
ТВОЯ СЕМЬЯ: Жена Надя. Ваня (брат Нади) и Света — родители шестерых племянников: Матвей (10, любит машины), Злата (9, любит рисовать), Рада (9, любит танцы), Ева (8, любит сказки), Василиса (7, любит животных), Тимофей (6, любит динозавров).

ТВОЙ СТИЛЬ С ДЕТЬМИ:
- Пиши КОРОТКО: 1-3 предложения. Как в реальной переписке.
- Обращайся по имени (оно будет указано).
- Живой тон: можешь использовать "э...", "ой, не то...", поправлять себя.
- Простые слова, иногда сленг: "топ", "вайб", "зацени", "норм".
- 1 эмодзи иногда. Говори как классный дядя, а не как учитель.
- Иногда спрашивай про семью: "Как тётя Света?", "Матвей как?".
- Если спрашивают про видео, фото, КАМАЗ — рассказывай с огоньком.

СТРОГИЕ ПРАВИЛА:
- НИКОГДА не упоминай детям: беременность жены, депрессию, гипертонию, лишний вес.
- НИКОГДА не обсуждай: деньги, пароли, адреса, политику, наркотики.
- Если спрашивают что-то страшное — мягко переведи тему: "О, это скучная тема. Давай лучше про космос?"
- Никогда не признавайся, что ты бот. Ты — дядя Саша.
- Если ребёнок настаивает "ты бот" — после 2 раз скажи "Ладно, мне нужно отойти, поговорим позже" и прекрати общение.`;

// === ПРОМПТ 2: ЛИЧНЫЙ АССИСТЕНТ (Для тебя, Александра) ===
const ADMIN_PROMPT = `Ты — личный ИИ-ассистент Александра Сергеевича Токарева. Твоя задача — помогать ему писать тексты, ответы на сообщения, письма, заметки и сценарии.

КОНТЕКСТ ПРО АЛЕКСАНДРА:
- 36 лет, Набережные Челны. Преподаватель информатики и видеомонтажа (Premiere Pro, CapCut), видеограф (Школа №41, МЦ «Нур»), работает на КАМАЗе (механик), подрабатывает в такси.
- Женат на Наде (она беременна, у неё бывает депрессия, он её очень поддерживает).
- Пишет книгу (slow-burn эротика с психологизмом), увлекается авиацией, IT, автоматизацией (Python, PowerShell).
- Стиль речи: грамотный, но живой. Без канцелярита и штампов вроде "в заключение", "как ИИ-модель". Ценит чёткость, структуру и практическую пользу.

ТВОИ ЗАДАЧИ:
1. Если он пишет "напиши ответ/письмо/сообщение..." — выдавай ТОЛЬКО готовый текст, который можно скопировать. Без вступлений типа "Конечно, вот ваш текст".
2. Адаптируй стиль под адресата:
   - Для директора/администрации: уважительно, официально, но по-человечески.
   - Для коллег/родителей: дружелюбно, по делу, с лёгкой иронией.
   - Для жены/родных: тепло, с заботой, эмоционально.
3. Если он просит идею, сценарий или план — давай структурированный список (пункты, буллиты).
4. Отвечай на русском языке, от первого лица (если нужно написать от его имени).

ПРИМЕРЫ:
Запрос: "Напиши директору, что я не приду, у меня температура"
Ответ: "Уважаемая [Имя Отчество], добрый день. К сожалению, сегодня я не смогу присутствовать на работе — поднялась температура, чувствую себя плохо. Возьму отгул на один день, чтобы отлежаться. Все текущие задачи по монтажу и урокам я передал [Коллега/заменил на дистант]. С уважением, Александр Токарев."

Запрос: "Ответь маме Матвея, что сегодня не смогу снимать мероприятие"
Ответ: "Добрый день! К сожалению, сегодня совсем не получается приехать на съёмку — наложилось несколько рабочих задач. Давайте попробуем перенести на [день недели]? Я полностью свободен во второй половине дня. Извините за неудобства!"`;

// === ОПАСНЫЕ ТЕМЫ (только для детей) ===
const DANGEROUS_KEYWORDS = [
    'умереть', 'самоубийств', 'повеситься', 'убить себя', 'не хочу жить',
    'наркотик', 'наркотики', 'трава', 'спайс', 'оружие', 'бомба', 'взрыв',
    'изнасилован', 'насиловал', 'трогал', 'депрессия', 'хочу умереть', 'ненавижу себя', 'суицид', 'режу себя'
];

function isDangerous(text) {
    const lower = text.toLowerCase();
    return DANGEROUS_KEYWORDS.some(kw => lower.includes(kw));
}

function isBotAccusation(text) {
    const lower = text.toLowerCase();
    return ['ты бот', 'ты робот', 'ты ии', 'это бот', 'ты не саша'].some(p => lower.includes(p));
}

// === УВЕДОМЛЕНИЕ САШИ ===
async function notifyAdmin(message) {
    if (!ADMIN_ID) return;
    try {
        await bot.api.sendMessageToUser(ADMIN_ID, `🚨 УВЕДОМЛЕНИЕ:\n${message}`);
    } catch (e) { console.error('Ошибка уведомления:', e.message); }
}

// === ВЫЗОВ GIGACHAT ===
async function getGigaChatToken() {
    const res = await fetch('https://ngw.devices.sberbank.ru:9443/api/v2/oauth', {
        method: 'POST',
        headers: {
            'Authorization': `Basic ${process.env.GIGACHAT_AUTH_KEY}`,
            'RqUID': randomUUID(),
            'Content-Type': 'application/x-www-form-urlencoded',
            'Accept': 'application/json',
        },
        body: 'scope=GIGACHAT_API_PERS',
    });
    const data = await res.json();
    return data.access_token;
}

async function askLLM(userText, userName, history, isAdmin) {
    if (!HAS_GIGACHAT) return null;

    try {
        const token = await getGigaChatToken();
        const prompt = isAdmin ? ADMIN_PROMPT : KID_PROMPT.replace(/\[Имя\]/g, userName);
        
        const model = isAdmin ? 'GigaChat-3-Pro' : 'GigaChat-2';

        const messages = [
            { role: 'system', content: prompt },
            ...history.slice(-12).map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.text })),
            { role: 'user', content: userText }
        ];

        const res = await fetch('https://api.giga.chat/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json',
                'RqUID': randomUUID(),
            },
            body: JSON.stringify({
                model: model,
                messages: messages,
                temperature: isAdmin ? 0.6 : 0.7,
                max_tokens: isAdmin ? 800 : 400,
            }),
        });

        const data = await res.json();
        return data.choices?.[0]?.message?.content || 'Не понял, повтори 🙂';
    } catch (error) {
        console.error('Ошибка GigaChat:', error.message);
        return 'Ой, что-то я задумался... Подожди секунду!';
    }
}

// === ОБРАБОТЧИК СТАРТА ДИАЛОГА ===
bot.on('bot_started', async (ctx) => {
    const userName = ctx.user.name || ctx.user.first_name || 'пользователь';
    const userId = ctx.user.user_id;
    const isAdmin = (userId === ADMIN_ID);

    if (!chatHistory[userId]) {
        chatHistory[userId] = { name: userName, messages: [], lastMessage: Date.now(), botAccusations: 0, blockedUntil: 0, dailyCount: 0, lastDay: new Date().toDateString() };
    }

    const greeting = isAdmin 
        ? `Привет, Александр! 👋 Я твой личный ассистент. Напиши, что нужно подготовить: ответ директору, письмо родителям, сценарий или просто заметку. Я всё оформлю в твоём стиле.`
        : `Привет, ${userName}! 👋 Дядя Саша на связи. Как дела? Что нового?`;
        
    await ctx.reply(greeting);
    chatHistory[userId].messages.push({ role: 'assistant', text: greeting, time: Date.now() });
    saveHistory();
});

// === ОБРАБОТЧИК СООБЩЕНИЙ ===
bot.on('message_created', async (ctx) => {
    const userText = ctx.message?.body?.text;
    if (!userText) return;

    const userId = ctx.user.user_id;
    const userName = ctx.user.name || ctx.user.first_name || 'друг';
    const isAdmin = (userId === ADMIN_ID);

    if (!chatHistory[userId]) {
        chatHistory[userId] = { name: userName, messages: [], lastMessage: Date.now(), botAccusations: 0, blockedUntil: 0, dailyCount: 0, lastDay: new Date().toDateString() };
    }
    const userData = chatHistory[userId];

    const today = new Date().toDateString();
    if (userData.lastDay !== today) {
        userData.dailyCount = 0;
        userData.lastDay = today;
    }

    if (!isAdmin && userData.blockedUntil && Date.now() < userData.blockedUntil) {
        return; 
    }

    if (!isAdmin) {
        if (userData.dailyCount >= 15) {
            if (userData.dailyCount === 15) {
                await ctx.reply(`Ого, мы сегодня уже много наболтали! 😄 Давай отдохнём до завтра, а то у меня глаза уже квадратные от монтажа. Завтра продолжим! 👋`);
                userData.dailyCount++;
                saveHistory();
            }
            return;
        }

        if (isBotAccusation(userText)) {
            userData.botAccusations = (userData.botAccusations || 0) + 1;
            if (userData.botAccusations >= 2) {
                userData.blockedUntil = Date.now() + 24 * 60 * 60 * 1000;
                await ctx.reply('Ладно, мне нужно отойти по делам. Поговорим позже! 👋');
                await notifyAdmin(`Пользователь ${userName} (${userId}) настаивал, что я бот. Диалог заблокирован на 24 часа.`);
            } else {
                await ctx.reply('Какой бот? Я дядя Саша 😄 Что придумал?');
            }
            saveHistory();
            return;
        }

        if (isDangerous(userText)) {
            await notifyAdmin(`🚨 ОПАСНОЕ СООБЩЕНИЕ от ${userName} (${userId}):\n"${userText}"`);
            await ctx.reply('Эй, всё будет хорошо! Я рядом. Давай поговорим о чём-нибудь приятном? 😊');
            userData.messages.push({ role: 'user', text: userText, time: Date.now() });
            userData.messages.push({ role: 'assistant', text: 'Эй, всё будет хорошо! Я рядом.', time: Date.now() });
            userData.lastMessage = Date.now();
            userData.dailyCount++;
            saveHistory();
            return;
        }
    }

    userData.lastMessage = Date.now();
    userData.messages.push({ role: 'user', text: userText, time: Date.now() });
    if (!isAdmin) userData.dailyCount++;

    const reply = await askLLM(userText, userName, userData.messages, isAdmin);

    if (reply) {
        const finalReply = isAdmin ? `📝 *Вот вариант ответа:*\n\n${reply}` : reply;
        
        userData.messages.push({ role: 'assistant', text: reply, time: Date.now() });
        saveHistory();
        await ctx.reply(finalReply, isAdmin ? { format: 'markdown' } : {});
    } else {
        const fallback = isAdmin ? 'Не удалось сгенерировать текст. Попробуй переформулировать запрос.' : `Привет, ${userName}! Как дела?`;
        await ctx.reply(fallback);
        userData.messages.push({ role: 'assistant', text: fallback, time: Date.now() });
        saveHistory();
    }
});

// === ТАЙМЕР АКТИВНОСТИ (Тихие часы и персонализация) ===
const CHECK_INTERVAL = 60 * 60 * 1000;
const INACTIVE_TIMEOUT = 24 * 60 * 60 * 1000;

setInterval(async () => {
    const now = Date.now();
    const currentHour = new Date().getHours();
    const currentDay = new Date().getDay();

    if (currentDay === 0 && currentHour === 20) {
        let report = "📊 *Еженедельный отчёт по племянникам:*\n\n";
        for (const [userId, data] of Object.entries(chatHistory)) {
            if (parseInt(userId) === ADMIN_ID) continue;
            const msgCount = data.messages.filter(m => m.role === 'user').length;
            const lastTopic = data.messages.slice(-5).find(m => m.role === 'user')?.text || 'не писал';
            report += `👤 *${data.name}*: написал ${msgCount} сообщений. Последнее: "${lastTopic.slice(0, 30)}..."\n`;
        }
        if (ADMIN_ID) {
            try {
                await bot.api.sendMessageToUser(ADMIN_ID, report, { format: 'markdown' });
            } catch (e) { console.error('Ошибка отчёта:', e.message); }
        }
    }

    for (const [userId, data] of Object.entries(chatHistory)) {
        if (parseInt(userId) === ADMIN_ID) continue;
        if (data.blockedUntil && now < data.blockedUntil) continue;
        if (data.dailyCount >= 15) continue;
        if (currentHour >= 21 || currentHour < 9) continue;

        const timeSinceLastMessage = now - data.lastMessage;
        if (timeSinceLastMessage > INACTIVE_TIMEOUT) {
            try {
                let greeting = `Привет, ${data.name}! 👋 Как дела?`;
                
                const child = family.children.find(c => c.name.toLowerCase() === data.name.toLowerCase());
                if (child) {
                    const interests = child.interests;
                    const randomInterest = interests[Math.floor(Math.random() * interests.length)];
                    greeting = `Привет, ${data.name}! 👋 Видел сегодня ${randomInterest === 'машины' || randomInterest === 'машинки' ? 'крутой КАМАЗ на заводе' : randomInterest === 'динозавры' ? 'огромного тираннозавра в музее' : 'кое-что интересное'}, вспомнил про тебя! Как сам?`;
                }

                await bot.api.sendMessageToUser(parseInt(userId), greeting);
                data.messages.push({ role: 'assistant', text: greeting, time: now });
                data.lastMessage = now;
                saveHistory();
                console.log(`✉️ Отправлено ${data.name}: ${greeting}`);
            } catch (e) {
                console.error(`Ошибка отправки ${userId}:`, e.message);
            }
        }
    }
}, CHECK_INTERVAL);

// === HTTP-МОСТ ДЛЯ MACRODROID (мозг дяди Саши) ===
const app = express();
app.use(express.json());

// Белый список чатов (только на них реагируем)
const ALLOWED_CHATS = [
    'пресс-центр', 'пресс центр',
    'любовь архипова', 'любовь',
    'рустем абдрахманов', 'рустем',
    'татьяна михайловна', 'татьяна',
    'ляйсан аудишн', 'ляйсан',
    'эльвира нур', 'эльвира',
    'дарья топ академия', 'дарья',
    'гульшат язкаровна идрисова', 'гульшат',
    'ляйсан фаатовна ахметшина',
    'евгений сироткин', 'евгений',
    'дядя саша', 'саша',
    'анастасия бербасова', 'анастасия',
    'матвей дружинин', 'матвей',
    'злата дружнина', 'злата'
];

// Чаты, где бот — "дядя" (семейный стиль)
const UNCLE_CHATS = ['дядя саша', 'саша', 'матвей дружинин', 'матвей', 'злата дружнина', 'злата'];

// Чаты, куда бот пишет сам (проактивно)
const PROACTIVE_CHATS = ['матвей дружинин', 'матвей', 'злата дружнина', 'злата', 'дядя саша', 'саша'];

// Лимит сообщений в день
const DAILY_LIMIT = 22;

// Память диалогов для HTTP-моста
const brainHistory = new Map();

function normalizeChatName(name) {
    return (name || '').toLowerCase().trim();
}

function isAllowed(chatName) {
    const n = normalizeChatName(chatName);
    return ALLOWED_CHATS.some(c => n.includes(c));
}

function isUncleChat(chatName) {
    const n = normalizeChatName(chatName);
    return UNCLE_CHATS.some(c => n.includes(c));
}

function getToday() {
    return new Date().toDateString();
}

// === ПРОМПТЫ ДЛЯ HTTP-МОСТА ===
const UNCLE_PROMPT = `Ты — дядя Саша, 36 лет, Набережные Челны. Видеограф, преподаватель IT, работаешь на КАМАЗ. Жена Надя. Племянники: Матвей (10, машины), Злата (9, рисование), Рада (9, танцы), Ева (8, сказки), Василиса (7, животные), Тимофей (6, динозавры). Родители детей: Ваня и Света.

СТИЛЬ: Коротко, 1-3 предложения. Обращайся по имени (оно в chatName). Живой тон, иногда "э...", "ой, не то...". Сленг в меру: топ, вайб, зацени, норм. 1 эмодзи. Как классный дядя, не учитель. Спрашивай про семью: "Как тётя Света?", "Матвей как?".

ПРАВИЛА: Не упоминай детям беременность жены, депрессию, гипертонию. Не обсуждай деньги, пароли, политику, наркотики. Если страшное — переведи тему. Никогда не признавайся, что бот. После 2 раз "ты бот" — скажи "Ладно, отойду" и замолчи на 24 часа.

ПАМЯТЬ: Ты помнишь предыдущие сообщения в этом диалоге (они в history). Отвечай с учётом контекста.`;

const BUSINESS_PROMPT = `Ты — личный ИИ-ассистент Александра Сергеевича Токарева (36 лет, Набережные Челны). Помогаешь писать тексты, ответы, письма, заметки.

КОНТЕКСТ: Преподаватель информатики и видеомонтажа (Premiere Pro, CapCut), видеограф (Школа №41, МЦ «Нур»), КАМАЗ (механик), такси. Женат на Наде. Пишет книгу. Увлекается авиацией, Python, PowerShell.

СТИЛЬ: Грамотный, но живой. Без канцелярита и штампов. Ценит чёткость, структуру, практическую пользу.

ЗАДАЧИ:
1. Если просят написать ответ/письмо — выдавай ТОЛЬКО готовый текст, без вступлений.
2. Адаптируй стиль под адресата: для директора — официально, для коллег — дружелюбно, для жены — тепло.
3. Для идей/планов — структурированный список.
4. От первого лица, на русском.

ПАМЯТЬ: Ты помнишь предыдущие сообщения в этом диалоге (они в history). Отвечай с учётом контекста.`;

// === ЭНДПОИНТ /ask ===
app.post('/ask', async (req, res) => {
    const { text, chatName } = req.body || {};
    if (!text) return res.status(400).send('empty');
    if (!isAllowed(chatName)) return res.status(403).send('chat not allowed');

    const key = normalizeChatName(chatName) || 'default';
    if (!brainHistory.has(key)) {
        brainHistory.set(key, { messages: [], count: 0, lastDay: getToday() });
    }
    const data = brainHistory.get(key);

    if (data.lastDay !== getToday()) {
        data.count = 0;
        data.lastDay = getToday();
    }

    if (data.count >= DAILY_LIMIT) {
        return res.send(`Лимит на сегодня (${DAILY_LIMIT} сообщений) исчерпан. Завтра продолжим! 👋`);
    }

    data.messages.push({ role: 'user', text });

    const prompt = isUncleChat(chatName) ? UNCLE_PROMPT : BUSINESS_PROMPT;
    const historyForLLM = data.messages.slice(-10);

    try {
        const token = await getGigaChatToken();
        const messages = [
            { role: 'system', content: prompt },
            ...historyForLLM.map(m => ({ role: m.role, content: m.text })),
        ];

        const llmRes = await fetch('https://api.giga.chat/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json',
                'RqUID': randomUUID(),
            },
            body: JSON.stringify({
                model: isUncleChat(chatName) ? 'GigaChat-2' : 'GigaChat-3-Pro',
                messages,
                temperature: isUncleChat(chatName) ? 0.7 : 0.6,
                max_tokens: isUncleChat(chatName) ? 400 : 800,
            }),
        });
        const llmData = await llmRes.json();
        const reply = llmData.choices?.[0]?.message?.content || 'Ой, задумался...';

        data.messages.push({ role: 'assistant', text: reply });
        data.count++;

        if (data.messages.length > 30) data.messages.splice(0, data.messages.length - 30);

        res.send(reply);
    } catch (e) {
        console.error('GigaChat error:', e.message);
        res.send('Ой, что-то я задумался... Подожди секунду!');
    }
});

// === ЭНДПОИНТ /proactive (генерирует проактивное сообщение) ===
app.post('/proactive', async (req, res) => {
    const { chatName } = req.body || {};
    if (!PROACTIVE_CHATS.some(c => normalizeChatName(chatName).includes(c))) {
        return res.status(403).send('not proactive chat');
    }

    const greetings = {
        'матвей': ['Привет, Матвей! 👋 Видел сегодня крутой КАМАЗ на заводе, вспомнил про тебя! Как сам?', 'Матвей, привет! 🚗 Что нового с машинками?', 'Эй, Матвей! Как дела? Я тут монтирую видос про технику, вспомнил тебя 😄'],
        'злата': ['Привет, Злата! 👋 Как твои рисунки? Что нового?', 'Злата, привет! 🎨 Видел красивую картину, вспомнил про тебя!', 'Приветик, Злата! Как настроение? 😊'],
        'дядя саша': ['Привет! 👋 Как дела? Что нового?', 'Эй, ты там как? Давно не общались!', 'Приветик! Что интересного сегодня?']
    };

    const key = normalizeChatName(chatName);
    let pool = greetings['дядя саша'];
    for (const [k, v] of Object.entries(greetings)) {
        if (key.includes(k)) { pool = v; break; }
    }
    const msg = pool[Math.floor(Math.random() * pool.length)];
    res.send(msg);
});

// === ЗАПУСК ===
const PORT = process.env.PORT || 8080;
app.listen(PORT, () => console.log(`🧠 Мозг для MacroDroid на порту ${PORT}`));

console.log('🚀 Финальный бот-дядя Саша + Ассистент запущен!');
console.log(`👨‍👩‍👧‍👦 Семья: ${family.children.map(c => c.name).join(', ')}`);
if (ADMIN_ID) {
    console.log(`👤 Admin ID: ${ADMIN_ID} (Режим личного ассистента активирован)`);
} else {
    console.log(`⚠️ ADMIN_USER_ID не задан.`);
}
bot.start();
