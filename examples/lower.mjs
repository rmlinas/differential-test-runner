import { stdin, stdout } from "node:process";

const chunks = [];
for await (const chunk of stdin) chunks.push(chunk);
stdout.write(Buffer.concat(chunks).toString("utf8").toLowerCase());
