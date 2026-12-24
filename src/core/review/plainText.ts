import { visibleText } from "./learn/storyText.js";

const innermostDetails =
  /<details\b[^>]*>(?:(?!<details\b)[\s\S])*?<\/details>/gi;

function withoutDetails(text: string): string {
  const shorter = text.replace(innermostDetails, "");
  return shorter === text ? text : withoutDetails(shorter);
}

export function plainText(body: string): string {
  return withoutDetails(visibleText(body))
    .replace(/<sub>[\s\S]*?<\/sub>/gi, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
