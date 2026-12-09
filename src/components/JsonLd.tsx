import React from 'react';
import { DEFAULT_SEO_SETTINGS } from '@/lib/seo-defaults';
import { getDynamicSeoSettings } from '@/lib/dynamic-seo';

interface JsonLdProps {
  customSchema?: Record<string, any>;
}

export default async function JsonLd({ customSchema }: JsonLdProps) {
  const settings = customSchema ? DEFAULT_SEO_SETTINGS : await getDynamicSeoSettings();
  const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL || settings.siteUrl || DEFAULT_SEO_SETTINGS.siteUrl;
  const orgName = settings.organizationName || DEFAULT_SEO_SETTINGS.organizationName;
  const orgLegal = settings.organizationLegalName || DEFAULT_SEO_SETTINGS.organizationLegalName;
  const ogImg = settings.defaultOgImage || DEFAULT_SEO_SETTINGS.defaultOgImage;
  const resolvedOgImg = ogImg.startsWith('http') ? ogImg : `${BASE_URL}${ogImg.startsWith('/') ? ogImg : `/${ogImg}`}`;

  const defaultGraph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${BASE_URL}/#organization`,
        name: orgName,
        alternateName: [orgLegal, 'Veg Sri Lalitha'],
        url: BASE_URL,
        logo: {
          '@type': 'ImageObject',
          url: `${BASE_URL}/DOMEAL_Logo.png`,
          caption: `${orgName} Logo`,
        },
        image: resolvedOgImg,
        description: settings.defaultDescription || DEFAULT_SEO_SETTINGS.defaultDescription,
        email: settings.supportEmail || DEFAULT_SEO_SETTINGS.supportEmail,
        contactPoint: {
          '@type': 'ContactPoint',
          contactType: 'customer service',
          email: settings.supportEmail || DEFAULT_SEO_SETTINGS.supportEmail,
          telephone: settings.supportPhone || DEFAULT_SEO_SETTINGS.supportPhone,
          areaServed: 'GB',
          availableLanguage: ['en', 'hi', 'te'],
        },
        address: {
          '@type': 'PostalAddress',
          addressLocality: settings.addressCity || DEFAULT_SEO_SETTINGS.addressCity,
          addressRegion: settings.addressRegion || DEFAULT_SEO_SETTINGS.addressRegion,
          addressCountry: settings.addressCountry || DEFAULT_SEO_SETTINGS.addressCountry,
        },
        sameAs: Object.values(settings.socialLinks || DEFAULT_SEO_SETTINGS.socialLinks).filter(Boolean),
      },
      {
        '@type': ['FoodEstablishment', 'Restaurant'],
        '@id': `${BASE_URL}/#restaurant`,
        name: `${orgName} — Indian Tiffin & Meal Delivery London`,
        url: BASE_URL,
        image: resolvedOgImg,
        servesCuisine: settings.cuisineTypes?.length ? settings.cuisineTypes : DEFAULT_SEO_SETTINGS.cuisineTypes,
        priceRange: settings.priceRange || DEFAULT_SEO_SETTINGS.priceRange,
        currenciesAccepted: settings.currency || DEFAULT_SEO_SETTINGS.currency,
        paymentAccepted: 'Credit Card, Debit Card, Apple Pay, Google Pay, Worldpay, Stripe',
        address: {
          '@type': 'PostalAddress',
          addressLocality: settings.addressCity || DEFAULT_SEO_SETTINGS.addressCity,
          addressRegion: settings.addressRegion || DEFAULT_SEO_SETTINGS.addressRegion,
          addressCountry: settings.addressCountry || DEFAULT_SEO_SETTINGS.addressCountry,
        },
        geo: {
          '@type': 'GeoCoordinates',
          latitude: '51.5074',
          longitude: '-0.1278',
        },
        areaServed: (settings.servicedAreas?.length ? settings.servicedAreas : DEFAULT_SEO_SETTINGS.servicedAreas).map((area) => ({
          '@type': 'AdministrativeArea',
          name: area,
        })),
        hasMenu: `${BASE_URL}/menu`,
        acceptsReservations: 'false',
        potentialAction: {
          '@type': 'OrderAction',
          target: {
            '@type': 'EntryPoint',
            urlTemplate: `${BASE_URL}/menu`,
            inLanguage: 'en-GB',
            actionPlatform: [
              'http://schema.org/DesktopWebPlatform',
              'http://schema.org/MobileWebPlatform',
            ],
          },
          deliveryMethod: [
            'http://purl.org/goodrelations/v1#DeliveryModeDirectDownload',
          ],
        },
      },
      {
        '@type': 'WebSite',
        '@id': `${BASE_URL}/#website`,
        url: BASE_URL,
        name: orgName,
        description: settings.defaultDescription || DEFAULT_SEO_SETTINGS.defaultDescription,
        publisher: {
          '@id': `${BASE_URL}/#organization`,
        },
        inLanguage: 'en-GB',
      },
      {
        '@type': 'FAQPage',
        '@id': `${BASE_URL}/#faq`,
        name: `${orgName} Frequently Asked Questions & Brand Knowledge`,
        mainEntity: (settings.aiFaqs || DEFAULT_SEO_SETTINGS.aiFaqs || []).map((faq) => ({
          '@type': 'Question',
          name: faq.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: faq.answer,
          },
        })),
      },
    ],
  };

  const schemaToRender = customSchema || defaultGraph;

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaToRender) }}
    />
  );
}
