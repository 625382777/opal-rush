# Opal Rush: Cut & Appraise — 海外商店上架全攻略（Google Play / App Store / Web）

## 一、 海外商店可直接复制粘贴的英文 ASO 文案（针对美/澳/英/加搜索词优化）

* **App Name (30字符内)**: `Opal Rush: Cut & Appraise`
* **Subtitle / Short Description (80字符内)**:
  `Crack crystal geodes, slice Australian black opals & outsmart live gem bidders!`
* **App Store Keywords (100字符内，逗号分隔无空格)**:
  `opal,geode,crystal,gem,rock,cutting,asmr,appraisal,pawn,auction,haggle,miner,simulator,puzzle,no,ads`
* **Full Description (Google Play & App Store 通用)**:
  > **Turn Rough Outback Rocks into Million-Dollar Crown Jewels!**
  >
  > Step up to the lapidary saw in **Opal Rush: Cut & Appraise** — the tactile gem-hunting, window-grinding, and live-bidding simulator inspired by real Australian Black Opal miners and crystal geode hunters!
  >
  > **HOW WILL YOU PLAY YOUR LUCK?**
  > - **Inspect with UV Torch & Water Spray:** Shine your jeweler's torch through rough desert boulders to spot hidden rainbow color bars — or expose sneaky "skin-deep" potch traps!
  > - **Grind Peek Windows:** Rub the rough crust on your Dremel wheel. One flash of royal Harlequin fire sends surrounding collectors into a frenzy!
  > - **Live Uncut Bidding War:** Take guaranteed cash from high-roller speculators *before* cutting, or reject every offer and risk it all on the diamond trim saw!
  > - **Slice, Polish & Certify:** Dodge internal stress fractures, buff your cabochon or hollow amethyst geode to mirror gloss, mount in 18K Gold or Royal Crowns, and build your Private Gem Museum.
  >
  > **PLAYER-FIRST PROMISE:**
  > - **Zero Forced Ads.** Never get interrupted mid-cut.
  > - **Generous Free Trial:** Play Coober Pedy & Lightning Ridge completely free, then unlock all 5 global mines forever with a single optional $2.99 Master Pass!
  > - **100% Offline Playable.**

---

## 二、 零广告买断内购 SKU 配置参数

在 **Google Play Console -> Monetize -> In-app products** 或 **App Store Connect -> In-App Purchases (Non-Consumable)** 中创建：
* **Product ID (SKU)**: `com.luckstone.opalrush.master_pass`
* **Type**: Non-consumable（非消耗型永久买断）
* **Name**: `Master Lapidary Pass (Full Game Unlock)`
* **Price**: `$2.99 USD`（系统会自动换算全球各国货币）

> **对接真机扣款只需一步**：拿到商店后台密钥后，安装免费额度高达月流水 \$2,500 免抽成的 `@revenuecat/purchases-capacitor`，在 `src/services/storageAndBilling.ts` 的 `window.OpalNativeBilling` 钩子里传入购买调用即可切换为真实商店结算。

---

## 三、 低成本分步上线路线（Windows 电脑实操）

### 第 1 站：免费先上全球网页小游戏平台测数据 & 攒种子玩家（¥0 成本！）
运行 `npm.cmd run build` 后，把生成的 `dist` 文件夹压缩为 `.zip`：
1. 直接上传到 **itch.io**（支持海外玩家直接用 PayPal / 信用卡给你打赏或花 \$2.99 买完整版！无需版号、当天上线！）；
2. 同时提交给 **CrazyGames / Poki** 开发者后台测试留存。

### 第 2 站：花 $25（约 ¥180）上架 Google Play 全球区
1. 访问 [Google Play Console](https://play.google.com/console) 注册个人开发者账号（一次性 \$25，支持外币 Visa/Mastercard 卡支付）。
2. 生成原生安卓工程：
   ```powershell
   npx.cmd cap add android
   npm.cmd run cap:sync
   ```
   （也可以直接把代码推到私人 GitHub 仓库，仓库里内置的 `.github/workflows/mobile-release.yml` 会自动在云端帮你编译出 `.aab` 安装包供下载，连本地 Android Studio 都不用装！）
3. **免费过“12人连续14天封闭测试”技巧**：在 Reddit 社区 `r/AndroidClosedTesting` 发帖互测，1～2 天即可凑满 12 位海外真实测试者，挂满 14 天后点击“申请正式版权限”即可面向全球 170 国正式开售！
4. **隐私政策网址填写**：将 `dist/privacy-policy.html` 免费托管在 GitHub Pages 或 Cloudflare Pages，把链接填进商店后台即可一次过审。

### 第 3 站：赚回利润后上架 Apple App Store（$99/年）
当你通过 Google Play / itch.io 收到第一笔美金后，利用仓库内置的 GitHub Actions `macos-latest` 工作流或 Codemagic 免费额度（每月送 500 分钟 Mac 云编译时长），直接在 Windows 上打包 `.ipa` 推送到 App Store Connect！
