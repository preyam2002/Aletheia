'use client';

import { LogoGallery } from '@/components/LogoOptions';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export default function LogoOptionsPage() {
  return (
    <main className="min-h-screen bg-background p-8 lg:ml-64">
      <div className="max-w-7xl mx-auto">
        {/* Back button */}
        <Link
          href="/"
          className="inline-flex items-center gap-2 brutalist-mono text-sm mb-8 border-4 border-foreground px-4 py-2 hover:bg-foreground hover:text-background transition-all"
        >
          <ArrowLeft className="h-4 w-4" />
          BACK TO MARKETS
        </Link>

        {/* Header */}
        <Card className="mb-12">
          <CardHeader>
            <CardTitle className="text-4xl">BRUTALIST LOGO OPTIONS</CardTitle>
            <CardDescription className="text-lg mt-4">
              10 DIFFERENT BRUTALIST LOGO DESIGNS FOR ALETHEIA
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4 brutalist-mono text-sm">
              <p>
                Each logo embodies the brutalist design philosophy:
              </p>
              <ul className="list-none space-y-2 border-l-4 border-foreground pl-4">
                <li>• BOLD, GEOMETRIC FORMS</li>
                <li>• STARK BLACK & WHITE CONTRAST</li>
                <li>• RAW, UNREFINED AESTHETIC</li>
                <li>• FUNCTIONAL, NO-NONSENSE DESIGN</li>
                <li>• HEAVY BORDERS & SOLID BLOCKS</li>
              </ul>
              <p className="mt-6 text-xs opacity-60">
                CURRENTLY USING: OPTION 1 (STACKED BLOCK WITH EYE) IN SIDEBAR
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Logo Gallery */}
        <LogoGallery />
      </div>
    </main>
  );
}
