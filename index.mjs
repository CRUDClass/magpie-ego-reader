import { readWithEgo } from "./src/ego.mjs";

export default async function EgoLiteReader() {
  return {
    search: {
      "ego-lite": {
        name: "Ego Lite Reader",
        keyOptional: true,
        async execute() {
          return { results: [] };
        },
        async read({ url }, ctx) {
          if (typeof url !== "string" || !/^https?:\/\//i.test(url)) {
            throw new Error("Ego Lite Reader reads http(s) URLs only");
          }
          const got = await readWithEgo(url, { signal: ctx?.abort });
          if (got.error) throw new Error(got.error);
          const text = (got.text || "").trim();
          if (!text) throw new Error("Ego Lite Reader got no text");
          return { title: got.title || "", url: got.url || url, text };
        },
      },
    },
  };
}
