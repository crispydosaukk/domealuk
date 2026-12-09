import { NextRequest, NextResponse } from 'next/server';
import { dbAdmin } from '@/lib/firebase-admin';
import { verifyAdminRequest } from '@/lib/serverAdminAuth';
import { invalidateDynamicSeoCache } from '@/lib/dynamic-seo';
import { DEFAULT_SEO_SETTINGS, SeoSettings } from '@/lib/seo-defaults';

export async function GET(req: NextRequest) {
  try {
    let settings: SeoSettings = DEFAULT_SEO_SETTINGS;

    if (dbAdmin) {
      const snap = await dbAdmin.collection('settings').doc('seo').get();
      if (snap.exists) {
        settings = { ...DEFAULT_SEO_SETTINGS, ...snap.data() };
      } else {
        // Fallback: check settings/global.seo
        const globalSnap = await dbAdmin.collection('settings').doc('global').get();
        if (globalSnap.exists && globalSnap.data()?.seo) {
          settings = { ...DEFAULT_SEO_SETTINGS, ...globalSnap.data()?.seo };
        }
      }
    } else {
      const { getDoc, doc } = await import('firebase/firestore');
      const { db } = await import('@/lib/firebase');
      const snap = await getDoc(doc(db, 'settings', 'seo'));
      if (snap.exists()) {
        settings = { ...DEFAULT_SEO_SETTINGS, ...(snap.data() as any) };
      }
    }

    return NextResponse.json({ success: true, settings });
  } catch (err: any) {
    console.error('Error fetching SEO settings:', err);
    return NextResponse.json(
      { success: false, error: err.message, settings: DEFAULT_SEO_SETTINGS },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const authResult = await verifyAdminRequest(req, true);
    if (!authResult.ok) {
      return authResult.response;
    }

    const body = await req.json();
    const newSettings: SeoSettings = {
      ...DEFAULT_SEO_SETTINGS,
      ...body,
    };

    if (dbAdmin) {
      // Save directly to settings/seo
      await dbAdmin.collection('settings').doc('seo').set(newSettings, { merge: true });
      // Also mirror to settings/global for backwards compatibility
      await dbAdmin.collection('settings').doc('global').set({ seo: newSettings }, { merge: true });
    } else {
      const { setDoc, doc } = await import('firebase/firestore');
      const { db } = await import('@/lib/firebase');
      await setDoc(doc(db, 'settings', 'seo'), newSettings, { merge: true });
      await setDoc(doc(db, 'settings', 'global'), { seo: newSettings }, { merge: true });
    }

    invalidateDynamicSeoCache();

    // Safely sync public/llms.txt, public/sitemap.xml, and public/robots.txt on disk
    try {
      const fs = await import('fs');
      const path = await import('path');
      const siteUrl = (newSettings.siteUrl || 'https://domeal.co.uk').replace(/\/+$/, '');
      const nowIso = new Date().toISOString();

      if (newSettings.customLlmsTxt) {
        const llmsPath = path.join(process.cwd(), 'public', 'llms.txt');
        await fs.promises.writeFile(llmsPath, newSettings.customLlmsTxt, 'utf-8');
      }

      // Regenerate public/sitemap.xml from configured pages (excluding noIndex)
      const indexablePages = (newSettings.pages || []).filter((p) => !p.noIndex);
      if (indexablePages.length > 0) {
        const urlEntries = indexablePages
          .map((p) => {
            const loc = p.path === '/' ? siteUrl : `${siteUrl}${p.path.startsWith('/') ? p.path : `/${p.path}`}`;
            const freq = p.changeFrequency || 'weekly';
            const prio = typeof p.priority === 'number' ? p.priority.toFixed(1) : '0.8';
            return `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${nowIso}</lastmod>\n    <changefreq>${freq}</changefreq>\n    <priority>${prio}</priority>\n  </url>`;
          })
          .join('\n');

        const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlEntries}\n</urlset>\n`;
        const sitemapPath = path.join(process.cwd(), 'public', 'sitemap.xml');
        await fs.promises.writeFile(sitemapPath, sitemapXml, 'utf-8');
      }

      // Regenerate public/robots.txt from allowedPaths, disallowedPaths, and AI bots
      const allowLines = (newSettings.allowedPaths || ['/']).map((p) => `Allow: ${p}`).join('\n');
      const disallowLines = (newSettings.disallowedPaths || []).map((p) => `Disallow: ${p}`).join('\n');
      const aiBotSections = (newSettings.allowedAiBots || [])
        .map((bot) => {
          if (newSettings.aiIndexingEnabled) {
            return `User-agent: ${bot}\nAllow: /\nAllow: /llms.txt\nAllow: /llms-full.txt\n${disallowLines}`;
          }
          return `User-agent: ${bot}\nDisallow: /`;
        })
        .join('\n\n');

      const robotsTxt = [
        `# DoMeal Official Robots.txt`,
        `# Auto-synchronized from DoMeal SEO & AI Search Engine Management`,
        `# Domain: ${siteUrl}`,
        ``,
        `User-agent: *`,
        allowLines,
        disallowLines,
        ``,
        `# ========================================================`,
        `# SEARCH AI ENGINES & LARGE LANGUAGE MODELS`,
        `# ========================================================`,
        ``,
        aiBotSections,
        ``,
        `Sitemap: ${siteUrl}/sitemap.xml`,
        ``,
      ].join('\n');

      const robotsPath = path.join(process.cwd(), 'public', 'robots.txt');
      await fs.promises.writeFile(robotsPath, robotsTxt, 'utf-8');
    } catch {
      // Serverless environments with read-only file systems safely fall back to Firestore/route handler
    }

    return NextResponse.json({ success: true, message: 'SEO settings saved successfully', settings: newSettings });
  } catch (err: any) {
    console.error('Error saving SEO settings:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
