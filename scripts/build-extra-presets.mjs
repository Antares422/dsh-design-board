// 从 getdesign（awesome-design-md 的 npm 包，MIT）补进 OpenDesign 没收的 57 套：
// DESIGN.md 原文照搬，tokens.css 按各自 front matter 的取值映射到 OD 的共用 token 契约，
// components.html 用 OD 的 default 参考页套上各自的 :root。
// 用法：node scripts/build-extra-presets.mjs <getdesign templates 目录> [OD 预设源目录]
// 产物写进 presets-extra/，再由 build-presets.mjs 并入预设库。
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const TEMPLATES = process.argv[2]
const OD = process.argv[3] || join(homedir(), '.agents/opendesign-presets')
const OUT = fileURLToPath(new URL('../presets-extra/', import.meta.url))
if (!TEMPLATES) throw new Error('用法：node scripts/build-extra-presets.mjs <getdesign templates 目录>')

const SANS = 'system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif'
const MIX = (a, b, pct) => `color-mix(in oklab, ${a}, ${b} ${pct}%)`

// 取值都来自各自 DESIGN.md 的 colors/typography/rounded；缺的角色（fg-2、border-soft 等）按公式推出，
// text-2xl 以上和 container-max 里 DESIGN.md 没写的是按版式补的。
const BRANDS = [
  {
    id: '1win', name: '1win', category: 'Fintech & Crypto',
    description: 'Near-black crypto casino and sportsbook: heavy Inter, vivid green CTA, dense game tiles.',
    c: { bg: '#141415', surface: '#2e3035', fg: '#f0f2f5', muted: '#9aa1b1', border: '#2d2f33', accent: '#00b24b', on: '#ffffff' },
    font: { display: `Inter, ${SANS}`, body: `Inter, ${SANS}` },
    text: [12, 13, 14, 16, 20, 26, 33, 44], leading: [1.4, 1.1], tracking: '0', radius: [6, 8, 16], container: 1280,
    elev: '0 8px 24px rgba(0, 0, 0, 0.5)',
  },
  {
    id: 'aljazeera', name: 'Al Jazeera', category: 'Media & Consumer',
    description: 'Hard-news editorial system: flat white paper, dense Roboto headlines, one saturated orange.',
    c: { bg: '#ffffff', surface: '#ffffff', warm: '#f0f0f0', fg: '#000000', fg2: '#333333', muted: '#595959', border: '#d8d8d8', accent: '#fa9000', on: '#ffffff', danger: '#c31833', warn: '#ffa000' },
    font: { display: `Roboto, ${SANS}`, body: `Roboto, ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 36, 40], leading: [1.5, 1.2], tracking: '0', radius: [4, 10, 18], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.12)',
  },
  {
    id: 'dell-1996', name: 'Dell (1996)', category: 'Retro & Nostalgic',
    description: 'Catalog-era web: black page frame, flat colour-block ribbon cards, Arial Black over Times.',
    c: { bg: '#ffffff', surface: '#ffffff', warm: '#b3bd95', fg: '#000000', border: '#000000', accent: '#e91d2a', on: '#ffffff', danger: '#e91d2a', warn: '#fcc20f' },
    font: { display: `"Arial Black", Helvetica, Arial, sans-serif`, body: `"Times New Roman", Times, serif` },
    text: [11, 12, 14, 16, 18, 24, 30, 36], leading: [1.4, 1.0], tracking: '0', radius: [0, 0, 0], container: 960,
    elev: 'none',
  },
  {
    id: 'dji', name: 'DJI', category: 'Media & Consumer',
    description: 'Product-photography showroom: square gutter-separated tiles, white canvas, one engineering blue, pill actions.',
    c: { bg: '#ffffff', surface: '#ffffff', warm: '#f7f9fa', fg: '#262626', fg2: '#595959', muted: '#8c8c8c', border: '#d9d9d9', soft: '#f0f0f0', accent: '#0070d5', on: '#ffffff', danger: '#f5222d', warn: '#fa8c16' },
    font: { display: `"Open Sans", ${SANS}`, body: `"Open Sans", ${SANS}` },
    text: [12, 14, 16, 18, 20, 24, 32, 48], leading: [1.5, 1.08], tracking: '-0.03em', radius: [4, 8, 16], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.1)',
  },
  {
    id: 'hp', name: 'HP', category: 'Professional & Corporate',
    description: 'White-paper enterprise-consumer system: HP Electric Blue as the lone CTA, near-black ink, geometric sans.',
    c: { bg: '#ffffff', surface: '#ffffff', warm: '#f7f7f7', fg: '#1a1a1a', fg2: '#3d3d3d', muted: '#636363', border: '#e8e8e8', accent: '#024ad8', on: '#ffffff', active: '#0e3191', danger: '#b3262b' },
    font: { display: `"Forma DJR Micro", "Helvetica Neue", Arial, ${SANS}`, body: `"Forma DJR Micro", "Helvetica Neue", Arial, ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 44, 56], leading: [1.38, 1.0], tracking: '0', radius: [3, 4, 8], container: 1366,
    elev: '0 1px 3px rgba(0, 0, 0, 0.12)',
  },
  {
    id: 'jobright', name: 'Jobright', category: 'Productivity & SaaS',
    description: 'AI job-hunting platform: spring-mint green on black and white, pale mint bands, bold condensed Titillium Web.',
    c: { bg: '#ffffff', surface: '#ffffff', warm: '#ecffe0', fg: '#000000', fg2: '#3a3f47', muted: '#86909c', border: '#e5e7eb', accent: '#00f0a0', on: '#000000' },
    font: { display: `"Titillium Web", ${SANS}`, body: `Inter, ${SANS}` },
    text: [13, 14, 16, 18, 24, 32, 48, 80], leading: [1.6, 1.05], tracking: '-0.01em', radius: [12, 16, 24], container: 1200,
    elev: '0 4px 16px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'mercury', name: 'Mercury', category: 'Fintech & Crypto',
    description: 'Fintech banking: an ink-violet night homepage and near-white product pages held together by one indigo.',
    c: { bg: '#fbfcfd', surface: '#ffffff', warm: '#edecfb', fg: '#28253b', fg2: '#554e7b', muted: '#70707d', accent: '#5266eb', on: '#ffffff' },
    font: { display: `arcadiaDisplay, ${SANS}`, body: `arcadia, ${SANS}` },
    text: [12, 14, 16, 18, 24, 28, 42, 60], leading: [1.4, 1.1], tracking: '0', radius: [8, 12, 16], container: 1200,
    elev: '0 8px 24px rgba(40, 37, 59, 0.1)',
  },
  {
    id: 'mydealz', name: 'mydealz', category: 'E-Commerce & Retail',
    description: 'High-density German deals community: brand green, stacked white-card feed, hot/cold temperature badges.',
    c: { bg: '#f3f5f7', surface: '#ffffff', fg: '#000000', fg2: '#6b6d70', muted: '#a7a9ac', border: '#dfe1e4', accent: '#30a83c', on: '#ffffff', success: '#197e25', danger: '#ce1736', warn: '#fb6001' },
    font: { display: `"Averta CY", "Helvetica Neue", Arial, ${SANS}`, body: `"Averta CY", "Helvetica Neue", Arial, ${SANS}` },
    text: [12, 14, 16, 18, 20, 24, 36, 48], leading: [1.5, 1.1], tracking: '0', radius: [4, 8, 12], container: 1120,
    elev: '0 1px 4px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'nerdwallet', name: 'NerdWallet', category: 'Fintech & Crypto',
    description: 'Personal-finance comparison: one deep green over a ladder of mints, green hero band, near-white content.',
    c: { bg: '#ffffff', surface: '#ffffff', warm: '#effcf8', fg: '#000000', fg2: '#3d4045', muted: '#64666a', border: '#ebebec', accent: '#008254', on: '#ffffff', active: '#006642', danger: '#de2828' },
    font: { display: `"Gotham Display", Gotham, "Helvetica Neue", Arial, ${SANS}`, body: `Gotham, "Helvetica Neue", Arial, ${SANS}` },
    text: [12, 14, 16, 18, 20, 28, 36, 52], leading: [1.5, 1.15], tracking: '0', radius: [4, 8, 12], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'nintendo-2001', name: 'Nintendo (2001)', category: 'Retro & Nostalgic',
    description: 'Brushed-periwinkle console chrome: beveled metal panels, amber-glow navigation, outlined display type.',
    c: { bg: '#7a8aba', surface: '#ffffff', warm: '#dedede', fg: '#21242e', fg2: MIX('var(--fg)', 'var(--bg)', 15), muted: '#3d4f97', border: '#5a5f8c', accent: '#ecab37', on: '#21242e', active: '#e48600', danger: '#e60012', warn: '#f68d1f' },
    font: { display: `"Arial Black", Arial, sans-serif`, body: `Arial, Helvetica, sans-serif` },
    text: [10, 11, 12, 13, 15, 18, 28, 44], leading: [1.4, 1.0], tracking: '0', radius: [4, 6, 10], container: 960,
    elev: 'inset 1px 1px 0 rgba(255, 255, 255, 0.7), 2px 2px 0 rgba(33, 36, 46, 0.4)',
  },
  {
    id: 'oracle', name: 'Oracle', category: 'Professional & Corporate',
    description: 'Enterprise system on a warm neutral ladder: charcoal actions, Georgia serif product pages, red held to the wordmark.',
    c: { bg: '#ffffff', surface: '#fbf9f8', warm: '#f5f4f2', fg: '#161513', fg2: '#312d2a', border: '#e4e1dd', soft: '#e9e7e4', accent: '#312d2a', on: '#ffffff', active: '#47423e', danger: '#d63b25' },
    font: { display: `Georgia, "Times New Roman", serif`, body: `"Oracle Sans", ${SANS}` },
    text: [12, 14, 16, 18, 20, 24, 36, 56], leading: [1.4, 1.2], tracking: '0', radius: [4, 8, 12], container: 1744, gutter: 72,
    elev: '0 2px 8px rgba(22, 21, 19, 0.1)', focus: '0 0 0 3px rgba(34, 126, 158, 0.35)',
  },
  {
    id: 'oura', name: 'Oura', category: 'Media & Consumer',
    description: 'Warm-paper wellness: Editorial serif with a quiet grotesque, cream-and-earth palette, black ink bands.',
    c: { bg: '#f7f1e8', surface: '#ffffff', fg: '#1c1b1a', fg2: '#4a4741', muted: '#838280', border: '#e1dcd3', accent: '#2a72de', on: '#ffffff', danger: '#e33a22' },
    font: { display: `"Editorial New", Georgia, "Times New Roman", serif`, body: `AkkuratLL, "Helvetica Neue", Arial, ${SANS}` },
    text: [12, 14, 16, 18, 24, 40, 68, 110], leading: [1.5, 1.05], tracking: '0', radius: [8, 12, 24], container: 1280,
    elev: '0 8px 24px rgba(28, 27, 26, 0.08)',
  },
  {
    id: 'sap', name: 'SAP', category: 'Professional & Corporate',
    description: 'Enterprise system on white: two greys and one blue, quiet 60px chrome over a product tab rail.',
    c: { bg: '#ffffff', surface: '#ffffff', warm: '#f5f6f7', fg: '#000000', fg2: '#223548', muted: '#475e75', border: '#eaecee', accent: '#0057d2', on: '#ffffff', active: '#0040b0' },
    font: { display: `"72 Brand Variable", "72", ${SANS}`, body: `"72 Brand Variable", "72", ${SANS}` },
    text: [14, 15, 16, 18, 20, 28, 36, 57], leading: [1.5, 1.1], tracking: '0', radius: [4, 8, 12], container: 1280,
    elev: '0 2px 8px rgba(0, 0, 0, 0.1)',
  },
  {
    id: 'algolia', name: "Algolia", category: "Developer Tools",
    description: "A midnight-navy enterprise SaaS system that alternates deep #000033 bands with pale grey content sections, sets every headline in tightly tracked Sora, and spends its electric-blue gradient only on filled calls to action.",
    c: { bg: '#f6f6f6', surface: '#ffffff', warm: '#f5f5fa', fg: '#23263b', fg2: '#374151', muted: '#484c7a', border: '#d6d6e7', accent: '#1e59ff', on: '#ffffff', danger: '#bf0000' },
    font: { display: `Sora, ${SANS}`, body: `Inter, ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 48, 72], leading: [1.5, 1.05], tracking: '-0.052em', radius: [4, 8, 9], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'anthropic', name: "Anthropic", category: "AI & LLM",
    description: "A quiet, editorial research-lab site on warm ivory paper, where a sans-bold lead phrase runs straight into a serif sentence, every control is a small oat-toned pill or tab, collage artwork carries all the color, and near-black bands frame the footer and the Institute pages.",
    c: { bg: '#faf9f5', surface: '#f5f4ed', warm: '#f5f4ed', fg: '#141413', fg2: '#5e5d59', muted: '#5e5d59', border: '#dedcd1', accent: '#141413', on: '#faf9f5' },
    font: { display: `"Anthropic Serif", Georgia, "Times New Roman", serif`, body: `"Anthropic Sans", ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 48, 72], leading: [1.5, 1.0], tracking: '0', radius: [4, 10, 12], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'basecamp', name: "Basecamp", category: "Productivity & SaaS",
    description: "A plain-spoken, document-like marketing system built on a rotating pastel canvas, a single blue action colour, and a yellow marker-pen highlight that does the work most brands hand to headlines. Type is a fully fluid Graphik scale with no fixed steps, surfaces are white sheets floating on tinted paper, and depth comes from stacked low-opacity shadow rings rather than borders. Two monospace faces handle attribution and controls, and the whole system carries a first-class dark mode in which the yellow marker flips to purple.",
    c: { bg: '#f5faf6', surface: '#ffffff', warm: '#f4f5f5', fg: '#29353c', fg2: '#6d767b', muted: '#6d767b', border: '#eaebec', accent: '#2377d2', on: '#ffffff', success: '#19874d', danger: '#dd5942' },
    font: { display: `Graphik, ${SANS}`, body: `Graphik, ${SANS}` },
    text: [12, 14, 16, 18, 22, 28, 36, 44], leading: [1.5, 1.15], tracking: '-0.023em', radius: [5, 6, 8], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'bitbucket', name: "Bitbucket", category: "Developer Tools",
    description: "Atlassian's code-hosting product told on a bright white canvas in one saturated blue, with soft-geometric Charlie Display headlines, pill-shaped CTAs, angled color bands that tilt the page rhythm, and hairline-bordered 20px cards that frame real product screenshots.",
    c: { bg: '#ffffff', surface: '#ffffff', warm: '#f8f8f8', fg: '#101214', fg2: '#292a2e', muted: '#505258', border: '#b7b9be', accent: '#1868db', on: '#ffffff', success: '#5b7f24' },
    font: { display: `"Charlie Display", ${SANS}`, body: `"Charlie Text", ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 48, 64], leading: [1.56, 1.04], tracking: '-0.02em', radius: [3, 8, 20], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'character', name: "Character.AI", category: "AI & LLM",
    description: "A quiet zinc-grey product shell where a single near-black pill carries every call to action, a rounded white sign-up card floats over a faded character video, and the company pages switch to square black story cards, a black footer and one pastel aurora wash, all set in the proprietary atHauss grotesque.",
    c: { bg: '#f4f4f5', surface: '#fafafa', warm: '#f8f8f8', fg: '#26272b', fg2: '#585962', muted: '#585962', border: '#d9d9df', accent: '#202024', on: '#fafafa' },
    font: { display: `atHauss, ${SANS}`, body: `atHauss, ${SANS}` },
    text: [12, 14, 16, 18, 22, 28, 36, 44], leading: [1.5, 1.11], tracking: '-0.02em', radius: [12, 12, 24], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'chase', name: "Chase", category: "Fintech & Crypto",
    description: "A high-trust consumer-banking system built on a single saturated Chase Blue, a deliberately separate \"open an account\" green, and Open Sans handling everything from 9 px legal disclosure to 42 px hero display. The aesthetic is functional, photography-anchored, regulator-conscious — modest 4-8 px radii, thin hairlines, restrained 4 px elevation, full-bleed brand-blue bands as the only visual rhythm. Densely informational by design.",
    c: { bg: '#ffffff', surface: '#ffffff', fg: '#101820', muted: '#676c6f', border: '#bcbcbc', accent: '#0060f0', on: '#ffffff', success: '#128842', warn: '#d56b01', danger: '#bf2155' },
    font: { display: `"Open Sans", ${SANS}`, body: `"Open Sans", ${SANS}` },
    text: [12, 14, 16, 18, 22, 28, 36, 44], leading: [1.5, 1.5], tracking: '0', radius: [4, 6, 8], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'circleci', name: "CircleCI", category: "Developer Tools",
    description: "A cool-grey developer-platform system that alternates pale #f4f6f9 bands with deep navy panels, sets light-weight Inter headlines against oversized Space Grotesk wordmarks, and reserves its signature mint-green pill for every call to action.",
    c: { bg: '#f4f6f9', surface: '#ffffff', fg: '#161616', fg2: '#343434', muted: '#343434', border: '#d7dbe3', accent: '#00db75', on: '#005700' },
    font: { display: `Inter, ${SANS}`, body: `Inter, ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 48, 71], leading: [1.5, 1.2], tracking: '0', radius: [6, 8, 16], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'databricks', name: "Databricks", category: "Backend & Data",
    description: "An enterprise data platform site that alternates white and warm-stone bands with deep navy-teal sections, sets everything in DM Sans with DM Mono eyebrows and figures, and keeps every action square: a hot red fill for the one thing to do next, a navy fill for the alternative.",
    c: { bg: '#ffffff', surface: '#ffffff', fg: '#1b3139', fg2: '#5a6f77', muted: '#5a6f77', border: '#dce0e2', accent: '#eb1600', on: '#ffffff', success: '#00875c' },
    font: { display: `"DM Sans", ${SANS}`, body: `"DM Sans", ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 48, 72], leading: [1.5, 1.21], tracking: '0', radius: [4, 8, 8], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'deepseek', name: "DeepSeek", category: "AI & LLM",
    description: "A quiet research-lab front door built around one glass prompt box floating in a pale blue sky, thin geometric Montserrat headlines over DM Sans interface text, a single cobalt blue reserved for the send action, and a near-black Harness product page that inverts the same pill vocabulary.",
    c: { bg: '#f9f8f8', surface: '#ffffff', warm: '#ebf2f9', fg: '#1e232c', fg2: '#81858c', muted: '#575757', border: '#eae9e9', accent: '#4176e6', on: '#ffffff' },
    font: { display: `Montserrat, ${SANS}`, body: `"DM Sans", ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 40, 50], leading: [1.6, 1.55], tracking: '0', radius: [10, 12, 16], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'deloitte', name: "Deloitte", category: "Professional & Corporate",
    description: "A conservative global-consultancy system built on charcoal navigation, photographic hero scrims, an Open Sans single-family typographic ladder, and a single decisive teal-blue accent used for every CTA, link, and divider. Designed to feel institutional, restrained, and unmistakably enterprise.",
    c: { bg: '#ffffff', surface: '#ffffff', fg: '#000000', border: '#d0d0ce', accent: '#007cb0', on: '#ffffff', danger: '#d23939' },
    font: { display: `"Open Sans", ${SANS}`, body: `"Open Sans", ${SANS}` },
    text: [12, 14, 16, 18, 22, 28, 36, 44], leading: [1.55, 1.15], tracking: '0', radius: [8, 10, 12], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'docker', name: "Docker", category: "Developer Tools",
    description: "A warm off-white developer site that alternates near-black and electric-blue bands with rounded 48px tops, sets everything in GT Planar and GT Standard with GT Mono for labels, and keeps every control to small 3px-cornered rectangles with a single blue fill for the primary action.",
    c: { bg: '#fffdfa', surface: '#fffdfa', warm: '#f5f2ee', fg: '#101010', fg2: '#3f4348', muted: '#606369', border: '#d4d3d0', accent: '#475bff', on: '#ffffff' },
    font: { display: `"GT Planar", ${SANS}`, body: `"GT Standard", ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 48, 72], leading: [1.5, 1.1], tracking: '-0.03em', radius: [2, 6, 8], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'dribbble', name: "Dribbble", category: "Design & Creative",
    description: "A white, gallery-first marketplace set in Mona Sans, where near-black ink pills carry every action, a single pink marks search and highlighted words, lilac-tinted greys run the filters and badges, and an expanded Mona Sans with soft-shadow cards takes over the company story pages.",
    c: { bg: '#ffffff', surface: '#ffffff', warm: '#ecebf0', fg: '#0d0c22', fg2: '#524b63', muted: '#6e6d7a', border: '#e7e7e9', accent: '#0d0c22', on: '#ffffff' },
    font: { display: `"Mona Sans", ${SANS}`, body: `"Mona Sans", ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 48, 64], leading: [1.31, 1.2], tracking: '0', radius: [4, 12, 16], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'gamma', name: "Gamma", category: "Productivity & SaaS",
    description: "A dreamlike presentation-tool brand that travels from a starry navy night through bright sky gradients to a dusk footer, set in rounded ES Build display type over PP Mori text, with royal-blue and white pill buttons, frosted customer cards, deep-navy product showcase panels and a crisp white pricing grid.",
    c: { bg: '#ffffff', surface: '#ffffff', fg: '#002253', fg2: '#66666b', muted: '#66666b', border: '#dfdfe0', accent: '#0540ad', on: '#ffffff', success: '#1a561c' },
    font: { display: `"ES Build", ${SANS}`, body: `"PP Mori", ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 48, 72], leading: [1.5, 1.0], tracking: '-0.025em', radius: [6, 12, 16], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'gemini', name: "Gemini", category: "AI & LLM",
    description: "A signed-out AI chat shell on warm off-white, where a white left rail, one floating white prompt pill and a soft sky-blue glow carry the whole page, every control is a fully rounded pill, the only fill color is a pale sky blue on Sign in and Download, and Google blue is kept for text links.",
    c: { bg: '#faf9f9', surface: '#ffffff', fg: '#1f1f1f', fg2: '#444746', muted: '#444746', accent: '#9dd2ff', on: '#000000' },
    font: { display: `"Google Sans Flex", ${SANS}`, body: `"Google Sans Flex", ${SANS}` },
    text: [12, 14, 16, 18, 22, 28, 36, 44], leading: [1.33, 1.22], tracking: '0', radius: [20, 28, 32], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'ghost', name: "Ghost", category: "Editorial & Print",
    description: "A confident open-source publishing brand set in bold Inter, moving through white, slate, navy and near-black bands, with small black 6px buttons, a per-page accent (electric lime or hot pink) on the closing call to action, and full-bleed product frames that carry most of the color.",
    c: { bg: '#ffffff', surface: '#f1f5f9', warm: '#f1f5f9', fg: '#000000', fg2: '#6b7280', muted: '#64748b', border: '#e5e7eb', accent: '#15171a', on: '#ffffff' },
    font: { display: `Inter, ${SANS}`, body: `Inter, ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 48, 72], leading: [1.5, 1.0], tracking: '-0.025em', radius: [4, 8, 16], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'gitbook', name: "GitBook", category: "Developer Tools",
    description: "A bright, paper-white documentation brand where warm near-black pill buttons do the work, a single hot orange marks the key phrase of each headline, every badge and every mono eyebrow, and soft stone greys build hairline-bordered cards, framed product mockups and a quiet off-white closing band; pricing adds an orange-outlined featured column with a faint diagonal orange wash, and the demo page sets its form on an off-white rounded card.",
    c: { bg: '#ffffff', surface: '#fafaf9', warm: '#efeeed', fg: '#1c1917', fg2: '#57534d', muted: '#57534d', border: '#efeeed', accent: '#1c1917', on: '#ffffff' },
    font: { display: `"General Sans", ${SANS}`, body: `"General Sans", ${SANS}` },
    text: [12, 14, 16, 18, 22, 28, 36, 44], leading: [1.5, 1.0], tracking: '-0.02em', radius: [4, 10, 12], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'gitlab', name: "GitLab", category: "Developer Tools",
    description: "A square-cornered, near-black and off-white enterprise system that alternates graphite bands with paper-white pricing grids, sets everything in GitLab Sans with a monospaced GitLab Mono voice for eyebrows and stats, and spends its color only on a purple-pink-orange gradient rendered as pixel dither.",
    c: { bg: '#fcfbfc', surface: '#fcfbfc', warm: '#f2f1f5', fg: '#18171d', fg2: '#74717a', muted: '#74717a', border: '#d1d0d3', accent: '#18171d', on: '#fcfbfc' },
    font: { display: `"GitLab Sans", ${SANS}`, body: `"GitLab Sans", ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 48, 72], leading: [1.5, 1.04], tracking: '-0.03em', radius: [4, 16, 16], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'jenkins', name: "Jenkins", category: "Developer Tools",
    description: "A plain, document-first open-source site on white, framed by a charcoal top bar and a saturated cerulean footer, where a Georgia serif wordmark and the butler mascot carry the personality and every action is a soft tinted pill of blue or slate instead of a solid fill.",
    c: { bg: '#ffffff', surface: '#ffffff', warm: '#f9fafb', fg: '#000c1a', fg2: '#476485', muted: '#476485', border: '#e5e6e8', accent: '#006cf6', on: '#ffffff' },
    font: { display: `Georgia, Georgia, "Times New Roman", serif`, body: SANS },
    text: [12, 14, 16, 18, 24, 32, 48, 64], leading: [1.66, 1.14], tracking: '0', radius: [5, 11, 16], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'langchain', name: "LangChain", category: "AI & LLM",
    description: "A near-black engineering site lit in pale ice blue, where ultra-light TWK Lausanne headlines meet a monospaced Aeonik Mono voice for every button, link and label, dark bands alternate with an ice-white product canvas, and thin sky-blue gradient frames, dot-matrix illustrations and agent-graph diagrams carry the technical atmosphere.",
    c: { bg: '#030710', surface: '#030710', fg: '#cce9ff', fg2: '#9a9c9f', muted: '#9a9c9f', border: '#262c36', accent: '#e5f4ff', on: '#030710' },
    font: { display: `"TWK Lausanne", ${SANS}`, body: `"TWK Lausanne", ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 48, 72], leading: [1.4, 1.1], tracking: '-0.03em', radius: [7, 14, 18], container: 1200,
    elev: '0 8px 24px rgba(0, 0, 0, 0.45)',
  },
  {
    id: 'mckinsey', name: "McKinsey", category: "Professional & Corporate",
    description: "A flagship consulting brand built on a stark editorial foundation of light-weight oversized McKinsey Sans headlines, full-bleed photography, and razor-sharp zero-radius chrome, anchored by an electric-blue action color over a deep-navy and cool-gray neutral system that reads as authoritative, restrained, and unmistakably corporate.",
    c: { bg: '#ffffff', surface: '#ffffff', warm: '#f7f7f7', fg: '#000000', border: '#e6e6e6', accent: '#2251ff', on: '#ffffff', danger: '#d51f31' },
    font: { display: `"McKinsey Sans", ${SANS}`, body: `"McKinsey Sans", ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 48, 72], leading: [1.5, 1.2], tracking: '0', radius: [2, 8, 10], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'midjourney', name: "Midjourney", category: "AI & LLM",
    description: "A two-faced system: a midnight-indigo landing page set in JetBrains Mono under a warped ASCII-art wordmark, with color-coded glass pill buttons, and a near-white app shell in DM Sans where a single vermilion splash marks the active route, the sign-up action and every link.",
    c: { bg: '#06051d', surface: '#314062', fg: '#ffffff', fg2: '#cad5e2', muted: '#cad5e2', border: '#232438', accent: '#f2330d', on: '#000000', success: '#009966' },
    font: { display: `"JetBrains Mono", ui-monospace, "SF Mono", Menlo, monospace`, body: `"JetBrains Mono", ui-monospace, "SF Mono", Menlo, monospace` },
    text: [12, 14, 16, 18, 24, 32, 40, 48], leading: [1.62, 1.25], tracking: '0', radius: [2, 6, 8], container: 1200,
    elev: '0 8px 24px rgba(0, 0, 0, 0.45)',
  },
  {
    id: 'mixpanel', name: "Mixpanel", category: "Backend & Data",
    description: "A pale, hairline-ruled analytics brand set in Garnett, with graphite and soft-grey pill buttons, prismatic violet-to-coral light behind the product, and deep wine, pine and indigo chapters that carry pastel titles and frosted controls.",
    c: { bg: '#fafafa', surface: '#ffffff', fg: '#1f2023', fg2: '#4b4b4b', muted: '#4b4b4b', border: '#eaeaea', accent: '#1f2023', on: '#ffffff' },
    font: { display: `Garnett, ${SANS}`, body: `Garnett, ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 40, 48], leading: [1.6, 1.2], tracking: '-0.02em', radius: [4, 10, 12], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'monday', name: "monday.com", category: "Productivity & SaaS",
    description: "A bright, status-driven Work OS aesthetic that pairs heavy Poppins display type and tight negative tracking with an electric-indigo primary CTA, a multi-status accent palette (working orange, stuck pink, done green, live yellow, marketing purple) and a generous spread of soft pastel callout cards over a clean white canvas.",
    c: { bg: '#ffffff', surface: '#ffffff', warm: '#f0f3ff', fg: '#323338', fg2: '#333333', muted: '#808080', border: '#dddfeb', accent: '#6161ff', on: '#ffffff', success: '#2a5c4e', warn: '#fdab3d', danger: '#ff7575' },
    font: { display: `Poppins, ${SANS}`, body: `Poppins, ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 48, 64], leading: [1.3, 1.2], tracking: '-0.02em', radius: [3, 6, 8], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'netlify', name: "Netlify", category: "Developer Tools",
    description: "A warm off-white canvas of large rounded white stages, near-black Systemia headlines set tight, one electric-cyan pill for every primary action, IBM Plex Mono for small uppercase labels, and a teal-to-blue-to-violet gradient reserved for highlighted words, the featured pricing ring and the giant footer wordmark.",
    c: { bg: '#f7f6f4', surface: '#ffffff', warm: '#f0eeea', fg: '#131619', fg2: '#56534c', muted: '#56534c', border: '#e7e5e0', accent: '#01d4e5', on: '#131619', success: '#3fb66b' },
    font: { display: `Systemia, ${SANS}`, body: `Systemia, ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 48, 72], leading: [1.5, 1.0], tracking: '-0.04em', radius: [6, 20, 30], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'nuxt', name: "Nuxt", category: "Developer Tools",
    description: "A dark-native developer site on near-black neutrals, where Outfit display headlines, a single mint-green accent and hairline-ringed panels frame code windows, module and template catalogues, and long-form documentation in one consistent Nuxt UI kit.",
    c: { bg: '#0a0a0a', surface: '#111111', warm: '#0f0f0f', fg: '#e5e5e5', fg2: '#d4d4d4', muted: '#a1a1a1', border: '#262626', accent: '#00dc82', on: '#171717', success: '#00dc82', warn: '#fdc700', danger: '#ff6467' },
    font: { display: `Outfit, ${SANS}`, body: `Inter, ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 48, 72], leading: [1.5, 1.0], tracking: '-0.025em', radius: [4, 8, 12], container: 1200,
    elev: '0 8px 24px rgba(0, 0, 0, 0.45)',
  },
  {
    id: 'palantir', name: "Palantir", category: "Backend & Data",
    description: "Palantir is enterprise software for governments, defense organizations, and industrial operators that ship software with consequence.",
    c: { bg: '#ffffff', surface: '#f7f7f7', warm: '#f7f7f7', fg: '#1e2124', fg2: '#1e1f2b', muted: '#1e1f2b', border: '#aaaaaa', accent: '#1e2124', on: '#ffffff', danger: '#ff4136' },
    font: { display: `"Alliance No.2", ${SANS}`, body: `"Alliance No.1", ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 48, 72], leading: [1.43, 0.97], tracking: '-0.042em', radius: [3, 6, 6], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'paypal', name: "PayPal", category: "Fintech & Crypto",
    description: "A monochrome-first marketing system where black ink and white canvas carry colossal PayPal Pro headlines at weight 900, and color arrives as full-bleed surface moments. sky-blue hero and ticker bands, a royal-blue statement band with giant type, and black media bands framing product photography. Actions are bordered pills (3px black ring at 32px radius, or full 1000px capsules), cards run 16-40px soft corners around photography, and the one warm note is a small yellow \"New\" badge with navy text.",
    c: { bg: '#ffffff', surface: '#f0f2f9', warm: '#f0f2f9', fg: '#000000', accent: '#000000', on: '#ffffff' },
    font: { display: `"PayPal Pro", ${SANS}`, body: `Plain, ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 48, 72], leading: [1.5, 1.0], tracking: '0', radius: [4, 12, 16], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'planetscale', name: "PlanetScale", category: "Backend & Data",
    description: "A database site typeset like a plain-text manual, with one 16px monospace size on off-white, one-pixel boxes, ASCII diagrams and dotted rules, orange for actions, blue for links and yellow for announcements.",
    c: { bg: '#fafafa', surface: '#fafafa', warm: '#ebebeb', fg: '#414141', fg2: '#737373', muted: '#737373', border: '#c1c1c1', accent: '#f35815', on: '#ffffff', success: '#13862e' },
    font: { display: `ui-monospace, "SF Mono", "JetBrains Mono", Menlo, Monaco, Consolas, monospace`, body: `ui-monospace, "SF Mono", "JetBrains Mono", Menlo, Monaco, Consolas, monospace` },
    text: [12, 14, 16, 18, 24, 32, 44, 56], leading: [1.5, 1.5], tracking: '0', radius: [2, 8, 12], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'prisma', name: "Prisma", category: "Backend & Data",
    description: "A bright white developer-platform site built from soft-cornered white cards on a paper-grain canvas, near-black pill CTAs, Sora display type over Inter body copy, and a three-stripe prism of cyan, yellow and coral that appears only as accents: check marks, eyebrow dots, tinted card heads and a gradient rim.",
    c: { bg: '#ffffff', surface: '#ffffff', warm: '#f5f5f5', fg: '#3a3b3c', fg2: '#646567', muted: '#646567', border: '#e5e5e5', accent: '#000000', on: '#ffffff' },
    font: { display: `Sora, ${SANS}`, body: `Inter, ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 40, 62], leading: [1.5, 1.06], tracking: '0', radius: [8, 10, 14], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'ramp', name: "Ramp", category: "Fintech & Crypto",
    description: "A quiet, near-monochrome finance system on white and warm stone surfaces, set entirely in one regular-weight grotesque, where a single acid-lime fill marks every primary action and a charcoal fill marks every secondary one.",
    c: { bg: '#ffffff', surface: '#f4f2f0', warm: '#f4f2f0', fg: '#0c0a08', fg2: '#6d6c6b', muted: '#6d6c6b', border: '#d2cecb', accent: '#e4f222', on: '#0c0a08' },
    font: { display: `Lausanne, ${SANS}`, body: `Lausanne, ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 48, 64], leading: [1.5, 1.0], tracking: '0', radius: [4, 8, 10], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'replit', name: "Replit", category: "Developer Tools",
    description: "A warm creation-tool brand set in tightly tracked Replit Diatype on cream, with a glowing prompt box, orange 8px actions, peach and coral bento tiles, huge-radius testimonial shapes and a quieter tinted pricing page.",
    c: { bg: '#faf6f1', surface: '#ffffff', warm: '#f6f5f4', fg: '#18191b', fg2: '#4b4d53', muted: '#6f6c6a', border: '#e0ded9', accent: '#ff3c00', on: '#ffffff' },
    font: { display: `"Replit Diatype", ${SANS}`, body: `"Replit Diatype", ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 48, 69], leading: [1.1, 1.0], tracking: '-0.06em', radius: [6, 8, 16], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'retool', name: "Retool", category: "Developer Tools",
    description: "A warm charcoal-and-bone site with light Saans headlines, Px Grotesk labels, bone pill buttons, hairline grids, a bone prompt box in the hero, and iridescent glass artwork; library pages flip to bone with a sky-blue header.",
    c: { bg: '#151515', surface: '#242424', fg: '#e9ebdf', fg2: '#cbccc4', muted: '#cbccc4', border: '#2e2f2d', accent: '#e9ebdf', on: '#151515' },
    font: { display: `Saans, ${SANS}`, body: `Saans, ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 48, 69], leading: [1.5, 1.05], tracking: '-0.022em', radius: [4, 8, 12], container: 1200,
    elev: '0 8px 24px rgba(0, 0, 0, 0.45)',
  },
  {
    id: 'sketch', name: "Sketch", category: "Design & Creative",
    description: "A calm, designer-first Mac brand that sets Reckless serif headlines over Inter on soft grey canvases, uses glossy black pills with pastel gradient halos for its key calls to action, and arranges product stories in 20px bento cards, sunlit pricing glass and quiet hairline feature grids.",
    c: { bg: '#f5f5f5', surface: '#ffffff', warm: '#f2f2f2', fg: '#212123', fg2: '#4a4a4a', muted: '#5c5c5c', border: '#e6e6e6', accent: '#151515', on: '#ffffff' },
    font: { display: `Reckless, Georgia, "Times New Roman", serif`, body: `Inter, ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 48, 72], leading: [1.5, 1.0], tracking: '-0.02em', radius: [6, 12, 20], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'snowflake', name: "Snowflake", category: "Backend & Data",
    description: "A bright enterprise site on white and cool-grey bands, where one sky blue carries every primary action, highlighted headline line and link, heavy Texta display type shouts in two-tone black and blue, pill buttons in uppercase sit beside softly shadowed white cards, and a deep navy footer closes every page.",
    c: { bg: '#ffffff', surface: '#fafafa', warm: '#f6f9fa', fg: '#000000', fg2: '#1a1a1a', muted: '#666666', border: '#cccccc', accent: '#249edc', on: '#ffffff' },
    font: { display: `Texta, ${SANS}`, body: `Lato, ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 48, 72], leading: [1.5, 0.84], tracking: '0', radius: [2, 8, 12], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'squareup', name: "Square", category: "Fintech & Crypto",
    description: "A humanistic commerce platform that pairs a custom high-contrast display serif with confident geometric sans typography, anchored by Square Blue (#006aff) pill CTAs over alternating photography-led hero canvases and crisp white feature sections.",
    c: { bg: '#ffffff', surface: '#ffffff', fg: '#1a1a1a', muted: '#707070', border: '#cccccc', accent: '#006aff', on: '#ffffff', success: '#00b23b', danger: '#cc0023' },
    font: { display: `"Square Sans Display VF", ${SANS}`, body: `"Square Sans Text VF", ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 48, 72], leading: [1.5, 1.05], tracking: '-0.008em', radius: [4, 6, 10], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'storybook', name: "Storybook", category: "Developer Tools",
    description: "A developer-tool site that opens on a midnight-navy home page lit by pink, orange and blue glows, then switches to bright white catalog and documentation pages built from thin zinc hairlines, Nunito Sans and a single sky-blue link color, with fully round pill controls throughout.",
    c: { bg: '#ffffff', surface: '#ffffff', warm: '#f8fafc', fg: '#000000', fg2: '#52525b', muted: '#71717a', border: '#e4e4e7', accent: '#029cfd', on: '#ffffff' },
    font: { display: `"Nunito Sans", ${SANS}`, body: `"Nunito Sans", ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 40, 56], leading: [1.5, 1.25], tracking: '0', radius: [4, 6, 22], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'suno', name: "Suno", category: "Media & Consumer",
    description: "A dark, listening-room interface where ivory pill buttons and a light Editorial New serif sit on near-black, cover art supplies the color, and grainy gold, red and magenta auras glow behind the hero, the app section and the pricing header.",
    c: { bg: '#101012', surface: '#252529', fg: '#f7f4ef', fg2: '#c2c2c1', muted: '#a3a3a3', border: '#303032', accent: '#f7f4ef', on: '#101012', success: '#02d95c' },
    font: { display: `"Editorial New", Georgia, "Times New Roman", serif`, body: `"Neue Montreal", ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 48, 72], leading: [1.56, 1.08], tracking: '-0.03em', radius: [4, 12, 16], container: 1200,
    elev: '0 8px 24px rgba(0, 0, 0, 0.45)',
  },
  {
    id: 'svelte', name: "Svelte", category: "Developer Tools",
    description: "A quiet, editorial framework site on near-white paper, where DM Serif Display headlines and Georgia prose read like a printed manual, Fira Sans runs the interface, a single burnt-orange red marks every link and active state, and controls are flat chips with a thicker bottom-right edge instead of filled buttons.",
    c: { bg: '#ffffff', surface: '#fdfdfd', fg: '#262626', fg2: '#666666', muted: '#666666', border: '#ebebeb', accent: '#d43008', on: '#ffffff' },
    font: { display: `"DM Serif Display", Georgia, "Times New Roman", serif`, body: `Georgia, Georgia, "Times New Roman", serif` },
    text: [12, 14, 16, 18, 24, 32, 40, 54], leading: [1.5, 1.2], tracking: '0', radius: [2, 4, 12], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'tailwindcss', name: "Tailwind CSS", category: "Developer Tools",
    description: "A white drafting sheet ruled with almost invisible lines, huge tightly tracked Inter headlines, ghosted utility classes in Plex Mono between the lines, small black pills, sky, pink and fuchsia labels, isometric line drawings and dark code windows.",
    c: { bg: '#ffffff', surface: '#fafafa', warm: '#fafafa', fg: '#030712', fg2: '#6a7282', muted: '#4a5565', border: '#f2f2f3', accent: '#000000', on: '#ffffff' },
    font: { display: `Inter, ${SANS}`, body: `Inter, ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 48, 72], leading: [1.75, 1.0], tracking: '-0.05em', radius: [4, 8, 12], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'threads', name: "Threads", category: "Social & Messaging",
    description: "A monochrome, content-first social shell set in the platform system face on white, where a black pill-cornered Log in button, hairline-divided post rows inside one rounded 640px column, a grey sign-in panel and a hand-drawn yellow trending marker carry the whole brand.",
    c: { bg: '#ffffff', surface: '#ffffff', warm: '#f5f5f5', fg: '#000000', fg2: '#424242', muted: '#999999', border: '#d9d9d9', accent: '#000000', on: '#ffffff' },
    font: { display: SANS, body: SANS },
    text: [12, 14, 16, 18, 22, 28, 36, 44], leading: [1.4, 1.4], tracking: '0', radius: [8, 10, 16], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'todoist', name: "Todoist", category: "Productivity & SaaS",
    description: "A calm, warm productivity brand on an off-white page, with Graphik semibold headlines, Inter copy, a single tactile red action with a peach lip, pastel tinted tiles and tabs, serif italic testimonials and peach closing bands.",
    c: { bg: '#fefdfc', surface: '#ffffff', fg: '#25221e', fg2: '#6f6c69', muted: '#6f6c69', border: '#d8d7d6', accent: '#e34432', on: '#ffffff' },
    font: { display: `Graphik, ${SANS}`, body: `Inter, ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 40, 55], leading: [1.6, 1.15], tracking: '-0.01em', radius: [6, 10, 15], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'v0', name: "v0", category: "AI & LLM",
    description: "A near-monochrome product site on an off-white canvas, where a single prompt box carries the home page, Geist headlines run with tight negative tracking, every surface is a white panel edged by a faint hairline, and the only filled color is a near-black pill or square-cornered button.",
    c: { bg: '#fafafa', surface: '#ffffff', warm: '#f2f2f2', fg: '#171717', fg2: '#4d4d4d', muted: '#4d4d4d', border: '#ebebeb', accent: '#171717', on: '#ffffff' },
    font: { display: `Geist, ${SANS}`, body: `Geist, ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 48, 72], leading: [1.5, 1.0], tracking: '-0.06em', radius: [4, 8, 12], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
  {
    id: 'vite', name: "Vite", category: "Developer Tools",
    description: "A dark, ruled marketing page where a near-black canvas is sliced into hairline-framed cells, a grainy electric-violet texture carries every moment of color, and APK Protocol headlines sit over quiet Inter copy; behind it, a crisp white VitePress documentation shell with one deep violet for every link and active state.",
    c: { bg: '#16171d', surface: '#14121a', fg: '#ffffff', fg2: '#b9b9bb', muted: '#867e8e', border: '#3b3440', accent: '#6b1eb9', on: '#ffffff' },
    font: { display: `"APK Protocol", ${SANS}`, body: `Inter, ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 40, 60], leading: [1.75, 1.12], tracking: '-0.05em', radius: [4, 11, 12], container: 1200,
    elev: '0 8px 24px rgba(0, 0, 0, 0.45)',
  },
  {
    id: 'ysl', name: "Saint Laurent", category: "E-Commerce & Retail",
    description: "A severe black-on-white luxury storefront where the interface all but disappears behind photography, set entirely in small uppercase Helvetica, with square-cornered black buttons, hairline underlined form fields, and product packshots floating on a soft warm-grey tile.",
    c: { bg: '#ffffff', surface: '#f8f7f5', warm: '#f8f7f5', fg: '#000000', muted: '#999999', accent: '#000000', on: '#ffffff' },
    font: { display: `Helvetica_Reg, ${SANS}`, body: `Helvetica_Reg, ${SANS}` },
    text: [12, 14, 16, 18, 24, 32, 44, 56], leading: [1.0, 1.33], tracking: '0', radius: [0, 0, 0], container: 1200,
    elev: '0 2px 8px rgba(0, 0, 0, 0.08)',
  },
]

const TEXT_STEPS = ['xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl', '4xl']

function tokensCss(b) {
  const c = b.c
  const lines = [
    ['bg', c.bg], ['surface', c.surface], ['surface-warm', c.warm ?? 'var(--surface)'],
    ['fg', c.fg], ['fg-2', c.fg2 ?? MIX('var(--fg)', 'var(--bg)', 30)], ['muted', c.muted ?? MIX('var(--fg)', 'var(--bg)', 45)], ['meta', 'var(--muted)'],
    ['border', c.border ?? MIX('var(--fg)', 'var(--bg)', 85)], ['border-soft', c.soft ?? MIX('var(--border)', 'var(--bg)', 50)],
    ['accent', c.accent], ['accent-on', c.on], ['accent-hover', MIX('var(--accent)', 'black', 8)],
    ['accent-active', c.active ?? MIX('var(--accent)', 'black', 14)],
    ['success', c.success ?? '#16a34a'], ['warn', c.warn ?? '#eab308'], ['danger', c.danger ?? '#dc2626'],
    ['font-display', b.font.display], ['font-body', b.font.body],
    ['font-mono', 'ui-monospace, "SF Mono", "JetBrains Mono", Menlo, Monaco, Consolas, monospace'],
    ...TEXT_STEPS.map((s, i) => [`text-${s}`, `${b.text[i]}px`]),
    ['leading-body', b.leading[0]], ['leading-tight', b.leading[1]], ['tracking-display', b.tracking],
    ...[['1', 4], ['2', 8], ['3', 12], ['4', 16], ['5', 20], ['6', 24], ['8', 32], ['12', 48]].map(([k, v]) => [`space-${k}`, `${v}px`]),
    ['section-y-desktop', '96px'], ['section-y-tablet', '68px'], ['section-y-phone', '48px'],
    ['radius-sm', `${b.radius[0]}px`], ['radius-md', `${b.radius[1]}px`], ['radius-lg', `${b.radius[2]}px`], ['radius-pill', '9999px'],
    ['elev-flat', 'none'], ['elev-ring', '0 0 0 1px var(--border)'], ['elev-raised', b.elev],
    ['focus-ring', b.focus ?? '0 0 0 3px color-mix(in oklab, var(--accent), transparent 70%)'],
    ['motion-fast', '150ms'], ['motion-base', '200ms'], ['ease-standard', 'cubic-bezier(0.2, 0, 0, 1)'],
    ['container-max', `${b.container}px`],
    ['container-gutter-desktop', `${b.gutter ?? 36}px`], ['container-gutter-tablet', '24px'], ['container-gutter-phone', '16px'],
  ]
  const body = lines.map(([k, v]) => `  --${k}: ${v};`).join('\n')
  return `/* ${b.name}：值取自 DESIGN.md 的 colors / typography / rounded；
 * fg-2、muted、border 等 DESIGN.md 没单列的角色按 fg/bg 公式推出，大字号和 container-max 按版式补。 */\n:root {\n${body}\n}\n`
}

const rootOf = (css) => css.match(/:root\s*\{[\s\S]*?\n\}/)[0]

const skeleton = readFileSync(join(OD, 'design-systems/default/components.html'), 'utf8')
const SKELETON_ROOT = skeleton.match(/:root\s*\{[\s\S]*?\n\s*\}/)[0]

function componentsHtml(b, css) {
  const root = rootOf(css).replace(/\n/g, '\n      ')
  return skeleton
    .replace(SKELETON_ROOT, () => root)
    .replace('Neutral Modern — reference components', `${b.name} — reference components`)
    .replace('Reference fixture · default', `Reference fixture · ${b.name}`)
    .replace('Display and body share Inter but differ', 'Display and body differ')
    .replaceAll('design-systems/default', `design-systems/${b.id}`)
}

rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })
for (const b of BRANDS) {
  const flat = join(TEMPLATES, `${b.id}.md`)
  const nested = join(TEMPLATES, b.id, 'DESIGN.md')
  const src = existsSync(flat) ? flat : nested
  if (!existsSync(src)) throw new Error(`缺模板：${flat} 或 ${nested}`)
  const dir = join(OUT, b.id)
  mkdirSync(dir)
  cpSync(src, join(dir, 'DESIGN.md'))
  const css = tokensCss(b)
  writeFileSync(join(dir, 'tokens.css'), css)
  writeFileSync(join(dir, 'components.html'), componentsHtml(b, css))
}
writeFileSync(join(OUT, 'index.json'), JSON.stringify({
  systems: BRANDS.map(({ id, name, category, description }) => ({ id, name, category, description })),
}, null, 2) + '\n')
console.log(`${BRANDS.length} 套 → presets-extra/`)
