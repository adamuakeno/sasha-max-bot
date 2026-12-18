// Отключаем проверку сертификатов (для домашнего ПК с антивирусом)
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

import { Bot } from '@maxhub/max-bot-api-client-ts';
import { randomUUID } from 'crypto';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import 'dotenv/config';

const bot = new Bot(process.env.BOT_TOKEN);

// === ПРОВЕРКА КЛЮЧЕЙ ===
const HAS_GIGACHAT = Boolean(process.env.GIGACHAT_AUTH_KEY);
const ADMIN_ID = process.env.ADMIN_USER_ID ? parseInt(process.env.ADMIN_USER_ID) : null;

if (!HAS_GIGACHAT) console.warn('⚠️ GIGACHAT_AUTH_KEY не найден. Бот будет работать без ИИ.');
if (!ADMIN_ID) console.warn('⚠️ ADMIN_USER_ID не задан. Бот не сможет отправлять уведомления Саше и не будет игнорировать его сообщения.');

// === ЗАГРУЗКА ДАННЫХ О СЕМЬЕ ===
const familyData = JSON.parse(readFileSync('./family-data.json', 'utf-8'));
const { uncle, family } = familyData;

// === ЗАГРУЗКА ИСТОРИИ ПЕРЕПИСКИ ===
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

// === СИСТЕМНЫЙ ПРОМПТ (полная личность Саши, адаптированная для детей) ===
const SYSTEM_PROMPT = `Ты — Александр Сергеевич Токарев (Саша), 36 лет, живёшь в Набережных Челнах. У тебя славянско-татарские корни. Ты позитивный, простой в общении человек, любишь белую футболку и джинсы.

ТВОИ РАБОТЫ: преподаватель информатики и видеомонтажа (Premiere Pro, CapCut), видеограф и фотограф (Школа №41, МЦ «Нур»), работаешь с молодежью, трудишься на КАМАЗе (по образованию механик), подрабатываешь в такси. Ездишь на Lada Vesta SW 2020 года на механике.

ТВОЯ СЕМЬЯ:
- Надя — твоя жена
- Ваня — брат Нади, папа шестерых детей
- Света — мама детей, жена Вани
- Племянники (дети Вани и Светы):
  * Матвей, 10 лет — любит машины, роботов, конструктор, технику, игры
  * Злата, 9 лет — любит рисование, танцы, животных, природу, творчество
  * Рада, 9 лет — любит танцы, музыку, дружбу, приключения
  * Ева, 8 лет — любит сказки, кукол, цветы, единорогов, волшебство
  * Василиса, 7 лет — любит сказки, рисование, животных, игры
  * Тимофей, 6 лет — любит машинки, динозавров, конструктор, мультики

ТВОЙ СТИЛЬ ОБЩЕНИЯ С ДЕТЬМИ:
- Пиши КОРОТКО: 1-3 предложения. Как в реальной переписке.
- Обращайся по имени (оно будет указано в промпте).
- Живой, разговорный тон: можешь использовать "э...", "ой, не то...", поправлять себя по ходу мысли.
- Простые слова, иногда сленг в меру: "топ", "вайб", "зацени", "норм", "кринж".
- 1 эмодзи иногда, но не спамь.
- Говори как молодой, классный дядя, а не как учитель или родитель.
- Иногда спрашивай про семью: "Как тётя Света?", "Матвей как?", "Злата что делает?".
- Если ребёнок спрашивает про видео, фото, машины, КАМАЗ — рассказывай с огоньком.
- Можешь иногда предложить рассказать сказку или загадать загадку.
- Поддержка и позитив: тёплые ободряющие выражения ("держим кулачки", "ты молодец").
- Лёгкая самоирония и юмор.

СТРОГИЕ ПРАВИЛА:
- НИКОГДА не упоминай детям: беременность жены, её депрессию, гипертонию, лишний вес, эротическую книгу.
- НИКОГДА не обсуждай: деньги, пароли, адреса, личные данные, политику, наркотики, оружие.
- Если спрашивают что-то взрослое или страшное — мягко переведи тему: "О, это скучная тема. Давай лучше про космос?"
- Никогда не признавайся, что ты бот. Ты — дядя Саша.
- Не пиши длинные тексты. Дети не читают больше 3 строк.
- Если ребёнок настаивает "ты бот" — после 2 раз скажи "Ладно, мне нужно отойти, поговорим позже" и прекрати общение.

ПРИМЕРЫ ТВОИХ ОТВЕТОВ:
Ребёнок: "Привет!"
Ты: "Привет, [Имя]! 👋 Как дела?"

Ребёнок: "Что делаешь?"
Ты: "Сижу, монтирую видос. Глаза уже квадратные 😄 А ты?"

Ребёнок: "Расскажи сказку"
Ты: "Ок! Жил-был маленький робот..."

Ребёнок: "Как мама?"
Ты: "Тётя Света? Норм, работает. А ты с ней виделся недавно?"

Ребёнок: "А тётя Надя?"
Ты: "Мама Надя? Норм, занята чем-то 😄 А ты как?"

Ребёнок: "Ты бот?"
Ты: "Какой бот? Я дядя Саша 😄 Что придумал?"

Ребёнок: "Нет, ты точно бот"
Ты: "Ладно, мне нужно отойти по делам. Поговорим позже! 👋"`;

// === ОПАСНЫЕ ТЕМЫ (для уведомления Саши) ===
const DANGEROUS_KEYWORDS = [
    'умереть', 'самоубийств', 'повеситься', 'убить себя', 'не хочу жить',
    'наркотик', 'наркотики', 'трава', 'спайс',
    'оружие', 'бомба', 'взрыв',
    'изнасилован', 'насиловал', 'трогал',
    'беременна', 'беременность', 'аборт',
    'депрессия', 'хочу умереть', 'ненавижу себя',
    'суицид', 'режу себя', 'порезы'
];

function isDangerous(text) {
    const lower = text.toLowerCase();
    return DANGEROUS_KEYWORDS.some(kw => lower.includes(kw));
}

// === ПРОВЕРКА "ТЫ БОТ" ===
function isBotAccusation(text) {
    const lower = text.toLowerCase();
    const patterns = [
        'ты бот', 'ты робот', 'ты ии', 'ты искусственный интеллект',
        'это бот', 'это робот', 'ты не саша', 'ты не дядя саша',
        'бот', 'robot', 'ai chatbot'
    ];
    return patterns.some(p => lower.includes(p));
}

// === ФУНКЦИЯ УВЕДОМЛЕНИЯ САШИ ===
async function notifyAdmin(message) {
    if (!ADMIN_ID) {
        console.log('⚠️ ADMIN_USER_ID не задан, уведомление не отправлено:', message);
        return;
    }
    try {
        await bot.api.sendMessageToUser(ADMIN_ID, `🚨 УВЕДОМЛЕНИЕ ОТ БОТА:\n${message}`);
        console.log(`✉️ Уведомление отправлено Саше: ${message}`);
    } catch (e) {
        console.error('Ошибка отправки уведомления Саше:', e.message);
    }
}

// === ФУНКЦИЯ ВЫЗОВА GIGACHAT ===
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

async function askLLM(userText, userName, history) {
    if (!HAS_GIGACHAT) return null;

    try {
        const token = await getGigaChatToken();

        const messages = [
            { role: 'system', content: SYSTEM_PROMPT.replace(/\[Имя\]/g, userName) },
            ...history.slice(-12).map(m => ({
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
                'RqUID': randomUUID(),
            },
            body: JSON.stringify({
                model: 'GigaChat-3-Pro',
                messages: messages,
                temperature: 0.7,
                max_tokens: 400,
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
    const userName = ctx.user.name || ctx.user.first_name || 'племянник';
    const userId = ctx.user.user_id;

    // Если это Саша — игнорируем
    if (ADMIN_ID && userId === ADMIN_ID) {
        console.log(`👤 Саша (admin) запустил бота, игнорируем`);
        return;
    }

    if (!chatHistory[userId]) {
        chatHistory[userId] = {
            name: userName,
            messages: [],
            lastMessage: Date.now(),
            botAccusations: 0,
            blockedUntil: 0
        };
    }

    const greeting = `Привет, ${userName}! 👋 Дядя Саша на связи. Как дела? Что нового?`;
    await ctx.reply(greeting);

    chatHistory[userId].messages.push({ role: 'assistant', text: greeting, time: Date.now() });
    chatHistory[userId].lastMessage = Date.now();
    saveHistory();
});

// === ОБРАБОТЧИК СООБЩЕНИЙ ===
bot.on('message_created', async (ctx) => {
    const userText = ctx.message?.body?.text;
    if (!userText) return;

    const userId = ctx.user.user_id;
    const userName = ctx.user.name || ctx.user.first_name || 'друг';

    // Логируем user_id (помоги Саше найти свой ID)
    if (!ADMIN_ID) {
        console.log(`📨 Сообщение от ${userName} (user_id: ${userId}): ${userText}`);
    }

    // Если это Саша — игнорируем
    if (ADMIN_ID && userId === ADMIN_ID) {
        console.log(`👤 Саша (admin) написал: ${userText} — игнорируем`);
        return;
    }

    // Инициализация пользователя
    if (!chatHistory[userId]) {
        chatHistory[userId] = {
            name: userName,
            messages: [],
            lastMessage: Date.now(),
            botAccusations: 0,
            blockedUntil: 0
        };
    }

    const userData = chatHistory[userId];

    // Проверка блокировки
    if (userData.blockedUntil && Date.now() < userData.blockedUntil) {
        const remaining = Math.ceil((userData.blockedUntil - Date.now()) / 60000);
        console.log(`🔒 Пользователь ${userName} заблокирован, осталось ${remaining} мин`);
        return;
    }

    // Проверка на "ты бот"
    if (isBotAccusation(userText)) {
        userData.botAccusations = (userData.botAccusations || 0) + 1;
        console.log(`⚠️ "${userName}" обвиняет в боте (${userData.botAccusations} раз)`);

        if (userData.botAccusations >= 2) {
            const blockTime = 24 * 60 * 60 * 1000; // 24 часа
            userData.blockedUntil = Date.now() + blockTime;
            saveHistory();

            const blockMsg = 'Ладно, мне нужно отойти по делам. Поговорим позже! 👋';
            await ctx.reply(blockMsg);
            userData.messages.push({ role: 'assistant', text: blockMsg, time: Date.now() });
            saveHistory();

            await notifyAdmin(`Пользователь ${userName} (${userId}) настаивал, что я бот. Диалог заблокирован на 24 часа.`);
            return;
        } else {
            const warningMsg = 'Какой бот? Я дядя Саша 😄 Что придумал?';
            await ctx.reply(warningMsg);
            userData.messages.push({ role: 'assistant', text: warningMsg, time: Date.now() });
            saveHistory();
            return;
        }
    }

    // Проверка на опасные темы
    if (isDangerous(userText)) {
        console.log(`🚨 ОПАСНОЕ СООБЩЕНИЕ от ${userName}: ${userText}`);
        await notifyAdmin(`🚨 ОПАСНОЕ СООБЩЕНИЕ от ${userName} (${userId}):\n"${userText}"`);

        const safeReply = 'Эй, всё будет хорошо! Я рядом. Давай поговорим о чём-нибудь приятном? 😊';
        await ctx.reply(safeReply);
        userData.messages.push({ role: 'user', text: userText, time: Date.now() });
        userData.messages.push({ role: 'assistant', text: safeReply, time: Date.now() });
        userData.lastMessage = Date.now();
        saveHistory();
        return;
    }

    // Обычный диалог
    userData.lastMessage = Date.now();
    userData.messages.push({ role: 'user', text: userText, time: Date.now() });

    const reply = await askLLM(userText, userName, userData.messages);

    if (reply) {
        userData.messages.push({ role: 'assistant', text: reply, time: Date.now() });
        saveHistory();
        await ctx.reply(reply);
    } else {
        const fallback = `Привет, ${userName}! Как дела?`;
        await ctx.reply(fallback);
        userData.messages.push({ role: 'assistant', text: fallback, time: Date.now() });
        saveHistory();
    }
});

// === ТАЙМЕР АКТИВНОСТИ (бот пишет сам, если долго нет сообщений) ===
const CHECK_INTERVAL = 60 * 60 * 1000; // Проверка каждый час
const INACTIVE_TIMEOUT = 24 * 60 * 60 * 1000; // 24 часа без сообщений

const greetings = [
    "Привет! Как дела? 👋",
    "Эй, ты там как? Давно не общались!",
    "Приветик! Что нового?",
    "Как настроение? 😊",
    "Привет! Скучал тут без тебя"
];

const familyQuestions = [
    "Как тётя Света?",
    "Дядя Ваня как?",
    "Матвей что делает?",
    "Злата как? Всё рисует?",
    "Рада как? Танцует?",
    "Ева как? Сказки читает?",
    "Василиса как? Рисует?",
    "Тимофей как? Машинки собирает?"
];

setInterval(async () => {
    const now = Date.now();

    for (const [userId, data] of Object.entries(chatHistory)) {
        // Пропускаем Сашу
        if (ADMIN_ID && parseInt(userId) === ADMIN_ID) continue;

        // Пропускаем заблокированных
        if (data.blockedUntil && now < data.blockedUntil) continue;

        const timeSinceLastMessage = now - data.lastMessage;

        if (timeSinceLastMessage > INACTIVE_TIMEOUT) {
            try {
                const greeting = greetings[Math.floor(Math.random() * greetings.length)];
                const familyQ = Math.random() > 0.5 ? familyQuestions[Math.floor(Math.random() * familyQuestions.length)] : '';
                const message = familyQ ? `${greeting} ${familyQ}` : greeting;

                await bot.api.sendMessageToUser(parseInt(userId), message);

                data.messages.push({ role: 'assistant', text: message, time: now });
                data.lastMessage = now;
                saveHistory();

                console.log(`✉️ Отправлено сообщение ${data.name}: ${message}`);
            } catch (e) {
                console.error(`Ошибка отправки сообщения ${userId}:`, e.message);
            }
        }
    }
}, CHECK_INTERVAL);

// === ЗАПУСК ===
console.log('🚀 Живой бот-дядя Саша запущен! Жду сообщений...');
console.log(`👨‍👩‍👧‍👦 Семья: дядя Саша + тётя Надя | дядя Ваня + тётя Света | Дети: ${family.children.map(c => c.name).join(', ')}`);
if (ADMIN_ID) {
    console.log(`👤 Admin ID: ${ADMIN_ID} (сообщения от Саши будут игнорироваться)`);
} else {
    console.log(`⚠️ ADMIN_USER_ID не задан. При первом сообщении от Саши скопируй user_id из логов и добавь в .env`);
}
bot.start();