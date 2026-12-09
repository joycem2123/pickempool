import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

/** The web page shell: tab title, icon colour and phone viewport. */
export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <title>Laces Out · NFL pick&apos;em pools</title>
        <meta name="description" content="Free NFL pick'em pools with your friends. Pick every game, with or without the spread." />
        <meta name="theme-color" content="#7A3B1C" />
        <meta name="apple-mobile-web-app-title" content="Laces Out" />
        <ScrollViewStyleReset />
      </head>
      <body>{children}</body>
    </html>
  );
}
