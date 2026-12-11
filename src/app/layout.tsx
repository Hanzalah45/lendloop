import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import { ConvexClientProvider } from "@/components/providers/convex-client-provider";
import { UiProviders } from "@/components/providers/ui-providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "LendLoop",
  description: "Borrow what you need. Lend what you don't.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full">
      <body className="flex min-h-full flex-col">
        <ClerkProvider>
          <ConvexClientProvider>
            <UiProviders>{children}</UiProviders>
          </ConvexClientProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
