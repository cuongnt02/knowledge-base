import {themes as prismThemes} from 'prism-react-renderer';
import type {Config} from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';
import knowledge from './plugins/knowledge';

// This runs in Node.js - Don't use client-side code here (browser APIs, JSX...)

const editUrl = 'https://github.com/cuongnt02/knowledge-base/edit/main/';

const config: Config = {
  title: 'Oliver and his knowledge dump',
  tagline: 'Free and Random',
  favicon: 'img/favicon.svg',

  // Future flags, see https://docusaurus.io/docs/api/docusaurus-config#future
  future: {
    v4: true, // Improve compatibility with the upcoming Docusaurus v4
  },

  url: 'https://cuongnt02.github.io',
  baseUrl: '/knowledge-base/',
  organizationName: 'cuongnt02',
  projectName: 'knowledge-base',

  onBrokenLinks: 'throw',

  i18n: {
    defaultLocale: 'en',
    locales: ['en'],
  },

  plugins: [knowledge],

  presets: [
    [
      'classic',
      {
        docs: {
          routeBasePath: 'notes',
          sidebarPath: false,
          breadcrumbs: false,
          editUrl,
        },
        blog: {
          blogTitle: 'Blog',
          blogDescription: 'Stories about learning things',
          postsPerPage: 'ALL',
          blogSidebarCount: 0,
          archiveBasePath: null,
          feedOptions: {type: ['rss', 'atom'], xslt: true},
          editUrl,
          onInlineTags: 'warn',
          onInlineAuthors: 'warn',
          onUntruncatedBlogPosts: 'ignore',
        },
        theme: {
          customCss: './src/css/custom.css',
        },
      } satisfies Preset.Options,
    ],
  ],

  themeConfig: {
    colorMode: {
      defaultMode: 'dark',
      disableSwitch: true,
      respectPrefersColorScheme: false,
    },
    prism: {
      theme: prismThemes.vsDark,
      darkTheme: prismThemes.vsDark,
    },
  } satisfies Preset.ThemeConfig,
};

export default config;
