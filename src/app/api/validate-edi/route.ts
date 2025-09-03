// src/app/api/validate-edi/route.ts
import { NextResponse } from 'next/server';
import { validateEdi } from '@/lib/edi/validator';

export async function POST(request: Request) {
  // Read the raw body as text. This is a Web API standard way to handle it.
  const ediData = await request.text();

  const result = await validateEdi(ediData);

  if (result.isValid) {
    return NextResponse.json(result, { status: 200 });
  } else {
    return NextResponse.json(result, { status: 400 });
  }
}