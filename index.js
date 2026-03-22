import Parser from "rss-parser";
import { Client } from "@notionhq/client";

const parser = new Parser();
const notion = new Client({ auth: process.env.NOTION_API_KEY });

const DATABASE_ID = process.env.NOTION_DB_ID;

// RSS
const feeds = {
  사회: "https://news.google.com/rss/headlines/section/topic/NATION?hl=ko&gl=KR&ceid=KR:ko",
  경제: "https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=ko&gl=KR&ceid=KR:ko",
  스포츠: "https://news.google.com/rss/headlines/section/topic/SPORTS?hl=ko&gl=KR&ceid=KR:ko",
};

// 👉 간단 요약 (Codex 느낌)
function summarize(text) {
  const sentences = text.split(".").slice(0, 3).join(".");
  return {
    kr: sentences,
    en: "[EN] " + sentences,
    conclusionKr: "이 뉴스의 핵심 내용을 요약한 것입니다.",
    conclusionEn: "This is a brief conclusion of the article."
  };
}

// 👉 오늘 날짜 (260322 형식)
function getTodayTitle() {
  const d = new Date();
  const yy = String(d.getFullYear()).slice(2);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yy}${mm}${dd}`;
}

// 👉 페이지 찾기 or 생성
async function getOrCreatePage() {
  const title = getTodayTitle();

  const res = await notion.databases.query({
    database_id: DATABASE_ID,
    filter: {
      property: "Title",
      title: {
        equals: title
      }
    }
  });

  if (res.results.length > 0) {
    return res.results[0].id;
  }

  const newPage = await notion.pages.create({
    parent: { database_id: DATABASE_ID },
    properties: {
      Title: {
        title: [{ text: { content: title } }]
      },
      Status: {
        select: { name: "시작 전" }
      }
    }
  });

  return newPage.id;
}

// 👉 뉴스 블록 생성
function createBlocks(category, article) {
  const text = article.contentSnippet || article.title;
  const sum = summarize(text);

  return [
    {
      object: "block",
      type: "heading_1",
      heading_1: {
        rich_text: [{ text: { content: `[${category}] ${article.title}` } }]
      }
    },
    {
      type: "heading_2",
      heading_2: {
        rich_text: [{ text: { content: "요약 (한국어)" } }]
      }
    },
    {
      type: "paragraph",
      paragraph: {
        rich_text: [{ text: { content: sum.kr } }]
      }
    },
    {
      type: "heading_2",
      heading_2: {
        rich_text: [{ text: { content: "요약 (영어)" } }]
      }
    },
    {
      type: "paragraph",
      paragraph: {
        rich_text: [{ text: { content: sum.en } }]
      }
    },
    {
      type: "heading_2",
      heading_2: {
        rich_text: [{ text: { content: "결론 (한국어)" } }]
      }
    },
    {
      type: "paragraph",
      paragraph: {
        rich_text: [{ text: { content: sum.conclusionKr } }]
      }
    },
    {
      type: "heading_2",
      heading_2: {
        rich_text: [{ text: { content: "결론 (영어)" } }]
      }
    },
    {
      type: "paragraph",
      paragraph: {
        rich_text: [{ text: { content: sum.conclusionEn } }]
      }
    },
    {
      type: "paragraph",
      paragraph: {
        rich_text: [{ text: { content: `출처: ${article.link}` } }]
      }
    }
  ];
}

// 👉 실행
(async () => {
  const pageId = await getOrCreatePage();

  for (const [category, url] of Object.entries(feeds)) {
    const feed = await parser.parseURL(url);
    const article = feed.items[0];

    const blocks = createBlocks(category, article);

    await notion.blocks.children.append({
      block_id: pageId,
      children: blocks
    });
  }
})();