// src/components/EdiValidatorForm.tsx
'use client';

import { useState } from 'react';
// Import the type from your library folder
import { EdiValidationResult } from '@/lib/edi/types';

export default function EdiValidatorForm() {
  const [ediInput, setEdiInput] = useState('');
  // Correctly type the state to allow null OR EdiValidationResult
  const [result, setResult] = useState<EdiValidationResult | null>(null);
  const [loading, setLoading] = useState(false);

  const handleValidate = async () => {
    setLoading(true);
    setResult(null);

    try {
      const response = await fetch('/api/validate-edi', {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain',
        },
        body: ediInput,
      });

      // It's good practice to check if the response was successful
      if (!response.ok) {
        // If the server returns a 400 or other error code
        const errorData = await response.json();
        // This will now match the type you expect
        setResult({ isValid: false, message: errorData.message || 'Validation failed.' });
      } else {
        const data = await response.json();
        // This will now match the type you expect
        setResult(data);
      }
    } catch (error) {
      // This part now works because the type is defined
      setResult({ isValid: false, message: 'An unexpected error occurred.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <h1>EDI X12 Validator</h1>
      <textarea
        value={ediInput}
        onChange={(e) => setEdiInput(e.target.value)}
        rows={10}
        cols={80}
        placeholder="Paste your EDI X12 data here..."
      />
      <br />
      <button onClick={handleValidate} disabled={loading}>
        {loading ? 'Validating...' : 'Validate EDI'}
      </button>

      {result && (
        <pre style={{ backgroundColor: '#f4f4f4', padding: '10px' }}>
          {JSON.stringify(result, null, 2)}
        </pre>
      )}
    </div>
  );
}