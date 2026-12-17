/**
 * Swizzled (ejected) from @docusaurus/theme-classic.
 * Moves the "Recent posts" sidebar to a right-hand column, so the article gets a
 * wider left column. On a post page the table of contents comes first and stays
 * in view, with a short list of other posts under it. List pages keep the full
 * list. On narrow screens the right column is hidden and the TOC folds away above
 * the article (mobileToc).
 * NOTE: ejected copy — re-diff against the installed theme-classic after upgrades.
 */
import React from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import {useLocation} from '@docusaurus/router';
import Layout from '@theme/Layout';

import styles from './styles.module.css';

const RECENT_ON_POST = 3;

const withoutSlash = (path) => path.replace(/\/$/, '');

function RecentPosts({title, items, small}) {
  return (
    <nav
      className={clsx(styles.recent, small && styles.recentSmall)}
      aria-label={title}>
      <div className={styles.recentTitle}>{title}</div>
      <ul className={styles.recentList}>
        {items.map((item) => (
          <li key={item.permalink}>
            <Link to={item.permalink} className={styles.recentLink}>
              {item.title}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export default function BlogLayout(props) {
  const {sidebar, toc, children, ...layoutProps} = props;
  const {pathname} = useLocation();
  // Only BlogPostPage passes `toc`. It is undefined on a post with no headings.
  const isPost = 'toc' in props;
  const allItems = sidebar?.items ?? [];
  const items = isPost
    ? allItems
        .filter((item) => withoutSlash(item.permalink) !== withoutSlash(pathname))
        .slice(0, RECENT_ON_POST)
    : allItems;
  const hasSidebar = items.length > 0;
  const hasAside = hasSidebar || Boolean(toc);
  return (
    <Layout {...layoutProps}>
      <div className="container margin-vert--lg">
        <div className="row">
          <main
            className={clsx('col', {
              'col--8': hasAside,
              'col--8 col--offset-2': !hasAside,
            })}>
            {toc && (
              <details className={styles.mobileToc}>
                <summary>On this page</summary>
                {toc}
              </details>
            )}
            {children}
          </main>
          {hasAside && (
            <aside className={clsx('col col--3 col--offset-1', styles.aside)}>
              <div className={clsx(isPost && styles.postRail)}>
                {toc && <div className={styles.toc}>{toc}</div>}
                {hasSidebar && (
                  <RecentPosts title={sidebar.title} items={items} small={isPost} />
                )}
              </div>
            </aside>
          )}
        </div>
      </div>
    </Layout>
  );
}
