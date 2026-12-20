# Blog authoring guide

The blog is the site homepage (served at `/`). Each post is a folder in
this directory named `YYYY-MM-DD-slug`. The folder holds the post as `index.md`
and its hero image as `figures/hero.png`. Other images for the post go in
`figures/` too.

```text
blog/2026-01-15-my-post/
├── index.md
└── figures/
    └── hero.png
```

## Add an original post

Create `blog/2026-01-15-my-post/index.md`:

```md
---
slug: my-post
title: "My post title"
authors: [ivan]
tags: [vector-search, ai-engineering]
description: One-sentence summary used for SEO and social cards.
image: ./figures/hero.png
---

![A short description of what the hero shows.](figures/hero.png)

Intro paragraph that shows on the post list.

<!-- truncate -->

The rest of the post...
```

- `authors` and `tags` are defined in `authors.yml` and `tags.yml`.
- Content pillars (tags): `vector-search`, `ai-engineering`, `devrel`, `data-engineering`.
- `<!-- truncate -->` marks where the homepage preview cuts off.
- `image` is the hero. It is used for the social card, and the first line of the
  body shows the same file at the top of the post.

The hero comes from the generator in the private `content-engine` repo
(`images/render.py`). Save its output as `figures/hero.png` in the post folder.

## Repost something with a canonical link

When republishing a post that first appeared elsewhere (e.g. the Weaviate blog),
add a canonical link so search engines credit the original. Your copy then
won't compete with it in rankings.

Create `blog/2026-01-15-my-repost/index.md`. The body starts with the `Head`
import, then the hero, then the "Originally published" note:

```mdx
---
slug: my-repost
title: "The reposted title"
authors: [ivan]
tags: [vector-search]
description: ...
image: ./figures/hero.png
---

import Head from '@docusaurus/Head';

![A short description of what the hero shows.](figures/hero.png)

:::note Originally published on Weaviate
This is a repost. [Read the original →](https://weaviate.io/blog/the-original-post)
:::

Intro paragraph that shows on the post list.

<!-- truncate -->

<Head>
  <link rel="canonical" href="https://weaviate.io/blog/the-original-post" />
</Head>

Full text or a summary + link back to the original...
```

See `2026-05-20-visualizing-a-social-network/index.md` for a working example.

> If you end up with many reposts, swizzle `BlogPostItem` to read a
> `canonical:` front-matter field instead of adding the `<Head>` tag by hand.
