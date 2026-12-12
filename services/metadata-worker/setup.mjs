import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const bucket = "dexlaunchpad-token-assets";
const isWindows = process.platform === "win32";

function run(command, args, { allowFailure = false, capture = false } = {}) {
  const result = spawnSync(command, args, {
    cwd: here,
    encoding: "utf8",
    shell: isWindows,
    stdio: capture ? "pipe" : "inherit"
  });
  if (capture) {
    if (result.stdout) process.stdout.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);
  }
  if (result.error) throw result.error;
  if (result.status !== 0 && !allowFailure) {
    throw new Error(command + " " + args.join(" ") + " failed");
  }
  return result;
}

try {
  console.log("\n[1/4] 安装项目依赖…");
  run("npm", ["install"]);

  console.log("\n[2/4] 检查 Cloudflare 登录状态…");
  const who = run("npx", ["wrangler", "whoami"], { allowFailure: true });
  if (who.status !== 0) {
    console.log("浏览器将打开 Cloudflare 授权页面，请登录并允许 Wrangler 访问。");
    run("npx", ["wrangler", "login"]);
    run("npx", ["wrangler", "whoami"]);
  }

  console.log("\n[3/4] 检查 R2 存储桶…");
  const list = run("npx", ["wrangler", "r2", "bucket", "list"], { capture: true, allowFailure: true });
  const bucketExists = list.status === 0 && (list.stdout || "").includes(bucket);
  if (!bucketExists) run("npx", ["wrangler", "r2", "bucket", "create", bucket]);

  console.log("\n[4/4] 部署 Worker…");
  const deployed = run("npx", ["wrangler", "deploy"], { capture: true });
  const output = (deployed.stdout || "") + "\n" + (deployed.stderr || "");
  const match = output.match(/https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+\.workers\.dev/i);
  if (!match) {
    console.log("\nWorker 已提交部署。请从上方部署输出中复制 workers.dev 地址。");
    process.exit(0);
  }

  const workerUrl = match[0].replace(/\/$/, "");
  const configPath = resolve(root, "frontend/config.js");
  const config = readFileSync(configPath, "utf8");
  const updated = config.replace(
    /const METADATA_API_URL = "[^"]*";/,
    'const METADATA_API_URL = "' + workerUrl + '";'
  );
  if (updated === config && !config.includes('const METADATA_API_URL = "' + workerUrl + '";')) {
    throw new Error("无法自动写入 frontend/config.js，请手动设置 METADATA_API_URL。");
  }
  writeFileSync(configPath, updated, "utf8");
  console.log("\n部署完成！");
  console.log("Worker：" + workerUrl);
  console.log("已自动写入 frontend/config.js。");
  console.log("最后把 frontend/config.js 的修改提交并推送到 GitHub，GitHub Pages 就会使用新服务。");
} catch (error) {
  console.error("\n部署未完成：" + (error?.message || error));
  process.exitCode = 1;
}
