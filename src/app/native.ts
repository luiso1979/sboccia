/**
 * Whether this is the app from the store. It is known when building (`pnpm
 * build:app`), so nothing of what follows ends up on the site.
 */
export const isApp = import.meta.env.MODE === "app";

/** Where a flower sent from the app opens: inside, the address is its own. */
const SITE = "https://luiso1979.github.io/sboccia/";

/** The address of a page as other people can open it. */
export const publicUrl = (link: string): string =>
  new URL(link, isApp ? SITE : location.href).href;

/** Android's own sheet: the page inside an app has no `navigator.share`. */
export async function shareFromApp(text: string, url: string): Promise<void> {
  const { Share } = await import("@capacitor/share");
  // closing the sheet counts as a failure, and there is nothing to say
  await Share.share({ title: "Sboccia", text, url }).catch(() => undefined);
}

/**
 * The back button of Android: `back` says whether there was somewhere to go.
 * From the collection the app steps aside, as it was.
 */
export function onBackButton(back: () => boolean): void {
  if (!isApp) return;
  void import("@capacitor/app").then(({ App }) =>
    App.addListener("backButton", () => {
      if (!back()) void App.minimizeApp();
    }),
  );
}
