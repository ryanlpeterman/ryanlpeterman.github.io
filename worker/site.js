// The page's own content: every row, social icon, About-me link and post, in
// the order the page shows them. Each outbound link has a key; the page links
// to /out/<key> and OUT below is the one table that turns a key back into its
// address (worker/page.js). A key names a place on the page, so the same
// address in two places has two keys and a click says which one was used.
//
// The words are Ryan's (last approved 2026-12-25): he asked for the keyboard
// line in About me and the "as seen on" line under the compute post to stay as
// they are.
import { ICONS } from './icons.js';

const SPOTIFY_SHOW = 'https://open.spotify.com/show/0MX9PyeCzDhdlyRv6slwIX';
const APPLE_SHOW = 'https://podcasts.apple.com/us/podcast/the-peterman-pod/id1777363835';
const YOUTUBE_CHANNEL = 'https://www.youtube.com/@RyanLPeterman/';
const KICKSTARTER = 'https://www.kickstarter.com/projects/ryanlpeterman/compose-simple-ergonomics-beautifully-done';
// Where the newsletter lives today. /newsletter (worker/page.js) sends there
// too: when the Substack moves, change it here and every profile, video
// description and show note that links to /newsletter follows.
export const SUBSTACK = 'https://www.developing.dev/';
// /go/<name>-<platform> (worker/go.js): the links in Ryan's profiles that belong
// to no episode, e.g. /go/spotify-yt on the YouTube channel. The ending names
// the profile the link is printed on, since an app that opens a link rarely says
// where it came from. In use: YouTube's channel links (Ryan, 2026-12-24).
export const PROFILE_LINKS = new Map([
  ['spotify', { url: SPOTIFY_SHOW, dest: 'sp' }],
  ['apple', { url: APPLE_SHOW, dest: 'ap' }],
  ['keyboard', { url: 'https://read.compose.llc/p/our-keyboard-design-reveal', dest: 'other' }]
]);
// /zuck (worker/page.js): Ryan's LinkedIn post about Zuck sharing the team's
// work, behind the card in his LinkedIn Featured section. Featured takes no
// link to LinkedIn's own posts, and the post's own card there is mostly blank,
// so the card points here. The picture is a screenshot of Zuck's post.
export const ZUCK_POST = {
  url: 'https://www.linkedin.com/posts/ryanlpeterman_mark-zuckerberg-on-instagram-our-instagram-activity-6994387208375873536-16ln',
  title: 'Zuck on our work',
  about: 'Reducing Instagram’s basic video compute time by 94%',
  image: 'https://www.ryanlpeterman.dev/zuck.png',
  width: 1200,
  height: 628,
  alt: 'Zuck’s Instagram post: “Our Instagram engineering team developed a way to dramatically improve video quality.” 42,206 likes'
};
const ZUCK_IG = 'https://www.instagram.com/p/CkihQRtO5yO/';
const ZUCK_FB = 'https://www.facebook.com/4/videos/884058129426425/';
const IG_COMPUTE_POST = 'https://engineering.fb.com/2022/11/04/video-engineering/instagram-video-processing-encoding-reduction/';
const QUIT_POST = 'https://www.developing.dev/p/i-quit-my-job';

export const PROFILE = {
  name: 'Ryan Peterman',
  bio: ['Building the podcast & ergonomic keyboard I wish existed', 'ex-software engineer @instagram, @meta']
};

export const META = {
  title: 'Ryan Peterman',
  description: 'Ryan Peterman — AI/ML engineer, writer of The Peterman Post, host of The Peterman Pod. All my links in one place.'
};

export const SOCIALS = [
  { key: 'social-x', label: 'X', url: 'https://x.com/ryanlpeterman', icon: ICONS.x },
  { key: 'social-linkedin', label: 'LinkedIn', url: 'https://www.linkedin.com/in/ryanlpeterman/', icon: ICONS.linkedin },
  { key: 'social-threads', label: 'Threads', url: 'https://www.threads.com/@ryanlpeterman', icon: ICONS.threads },
  { key: 'social-tiktok', label: 'TikTok', url: 'https://www.tiktok.com/@ryanlpeterman', icon: ICONS.tiktok },
  { key: 'social-instagram', label: 'Instagram', url: 'https://instagram.com/ryanlpeterman', icon: ICONS.instagram },
  { key: 'social-youtube', label: 'YouTube', url: YOUTUBE_CHANNEL, icon: ICONS.youtube }
];

// Each row: the whole row links where its first icon does (rowKey).
export const ROWS = [
  {
    title: 'The Peterman Pod',
    sub: 'New episodes weekly',
    rowKey: 'pod-row',
    platforms: [
      { key: 'pod-youtube', label: 'YouTube', url: YOUTUBE_CHANNEL, color: '#ff0000', icon: ICONS.youtube },
      { key: 'pod-spotify', label: 'Spotify', url: SPOTIFY_SHOW, color: '#1db954', icon: ICONS.spotify },
      { key: 'pod-apple', label: 'Apple Podcasts', url: APPLE_SHOW, color: '#a970ff', icon: ICONS.apple }
    ]
  },
  {
    title: 'Compose',
    sub: 'Ultra-low profile keyboard I’m building',
    rowKey: 'compose-row',
    platforms: [
      { key: 'compose-kickstarter', label: 'Kickstarter', url: KICKSTARTER, color: '#05ce78', icon: ICONS.kickstarter },
      { key: 'compose-newsletter', label: 'Newsletter (Substack)', url: 'https://read.compose.llc/', color: '#ff6719', icon: ICONS.substack }
    ]
  },
  {
    title: 'The Peterman Post',
    sub: 'Newsletter with 100k+ subscribers',
    rowKey: 'newsletter-row',
    platforms: [
      { key: 'newsletter-substack', label: 'Substack', url: SUBSTACK, color: '#ff6719', icon: ICONS.substack }
    ]
  }
];

// About me: each item is a list of pieces, text or { key, url, text }. Text
// pieces are written as they read, spaces included.
export const ABOUT = [
  [
    'Got promoted to Staff at Instagram 3 years out of college through a combination of luck and hard work. Mark Zuckerberg talked about part of that work on his ',
    { key: 'about-zuck-ig', url: ZUCK_IG, text: 'Instagram' },
    ' and ',
    { key: 'about-zuck-fb', url: ZUCK_FB, text: 'Facebook' },
    '.'
  ],
  [
    'Shared what I learned ',
    { key: 'about-substack', url: SUBSTACK, text: 'on my Substack' },
    ' and ',
    { key: 'about-100k', url: 'https://www.developing.dev/p/100000', text: 'grew it to 100k subscribers' },
    '.'
  ],
  [
    'Started a podcast and ',
    { key: 'about-quit', url: QUIT_POST, text: 'quit my job' },
    ' to work on it full time. I interview technical people about their career or whatever else I think might be interesting for people. I am not the focus of the show both figuratively and ',
    { key: 'about-focus', url: 'https://www.youtube.com/watch?v=sMllOlxVgD0', text: 'sometimes literally (see comments)' },
    '.'
  ],
  [
    'I\'m also ',
    { key: 'about-keyboard', url: KICKSTARTER, text: 'building an ergonomic keyboard' },
    ' because I didn\'t see any options that fit what I wanted.'
  ]
];

export const POSTS = [
  { key: 'post-quit-update', year: 2026, title: 'Update on Quitting My Job', url: 'https://www.developing.dev/p/update-on-quitting-my-job' },
  { key: 'post-quit', year: 2026, title: 'I Quit My Job', url: QUIT_POST },
  { key: 'post-quality-of-life', year: 2025, title: 'What To Buy That Improves Quality of Life', url: 'https://www.developing.dev/p/what-to-buy-that-improves-quality' },
  { key: 'post-confidence', year: 2024, title: 'Engineering Confidence', url: 'https://www.developing.dev/p/engineering-confidence' },
  { key: 'post-promoted', year: 2024, title: 'How To Get Promoted (Without Getting Lucky)', url: 'https://www.developing.dev/p/how-to-get-promoted-without-getting' },
  { key: 'post-scaling', year: 2024, title: 'Scaling Yourself', url: 'https://www.developing.dev/p/scaling-yourself' },
  { key: 'post-write', year: 2023, title: 'Why Engineers Need To Write', url: 'https://www.developing.dev/p/why-engineers-need-to-write' },
  {
    key: 'post-ig-compute',
    year: 2022,
    title: 'Reducing Instagram’s Basic Video Compute Time by 94%',
    url: IG_COMPUTE_POST,
    credibility: {
      zuck: [
        { key: 'post-ig-compute-zuck-ig', label: 'Zuck’s IG', url: ZUCK_IG },
        { key: 'post-ig-compute-zuck-fb', label: 'Zuck’s FB', url: ZUCK_FB }
      ],
      outlets: [
        { key: 'post-ig-compute-ex1', url: 'https://thenewstack.io/how-instagram-prepared-for-a-tsunami-of-high-definition-video/' },
        { key: 'post-ig-compute-ex2', url: 'https://siliconangle.com/2022/11/04/meta-develops-new-hardware-efficient-video-processing-method/' },
        { key: 'post-ig-compute-ex3', url: 'https://interestingengineering.com/culture/instagram-decreases-video-compute-time-by-94-without-updating-hardware' }
      ]
    }
  },
  { key: 'post-video-ads', year: 2021, title: 'Making Instagram Video Ads Performant', url: 'https://about.instagram.com/blog/engineering/making-instagram-video-ads-performant' },
  { key: 'post-threads-latency', year: 2021, title: 'Cutting Threads’ Send Latency in Half', url: 'https://about.instagram.com/blog/engineering/cutting-threads-send-latency-in-half' },
  { key: 'post-video-latency', year: 2020, title: 'Video Processing Latency Improvements', url: 'https://instagram-engineering.com/video-upload-latency-improvements-at-instagram-bcf4b4c5520a' }
];

// key → address, built once from everything above.
function buildOut() {
  const out = new Map();
  const add = (key, url) => {
    if (out.has(key)) throw new Error(`duplicate link key ${key}`);
    out.set(key, url);
  };
  for (const s of SOCIALS) add(s.key, s.url);
  for (const r of ROWS) {
    add(r.rowKey, r.platforms[0].url);
    for (const p of r.platforms) add(p.key, p.url);
  }
  for (const item of ABOUT) for (const piece of item) if (typeof piece === 'object') add(piece.key, piece.url);
  for (const p of POSTS) {
    add(p.key, p.url);
    if (p.credibility) {
      for (const c of p.credibility.zuck) add(c.key, c.url);
      for (const o of p.credibility.outlets) add(o.key, o.url);
    }
  }
  return out;
}

export const OUT = buildOut();
