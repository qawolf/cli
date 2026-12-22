import type { z } from "zod";

export type GitHubRequest = {
  body?: unknown;
  method?: "DELETE" | "GET" | "PATCH" | "POST" | "PUT";
  /** Starts with a slash, such as `/repos/acme/shop/pulls/12`. */
  path: string;
  query?: Record<string, number | string>;
};

export type GitHubAnswer<Data> =
  | { data: Data; type: "ok" }
  /** `status` is 0 when GitHub could not be reached or answered something else. */
  | { message: string; status: number; type: "failed" };

export type GitHubClient = {
  graphql: <Data>(
    schema: z.ZodType<Data>,
    query: string,
    variables: Record<string, unknown>,
  ) => Promise<GitHubAnswer<Data>>;
  /** Reads every page. */
  list: <Item>(
    schema: z.ZodType<Item>,
    request: Pick<GitHubRequest, "path" | "query">,
  ) => Promise<GitHubAnswer<Item[]>>;
  request: <Data>(
    schema: z.ZodType<Data>,
    request: GitHubRequest,
  ) => Promise<GitHubAnswer<Data>>;
};
