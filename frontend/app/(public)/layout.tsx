import type * as React from "react";

import { SceneTransition } from "@/components/3d";
import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-screen flex-col text-spatial-text">
      <Header role="public" />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <SceneTransition>{children}</SceneTransition>
      </main>
      <Footer />
    </div>
  );
}
