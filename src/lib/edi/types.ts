// src/lib/edi/types.ts

export interface EdiValidationResult {
  isValid: boolean;
  message: string;
  error?: string;
  parsedData?: any;
}

// Represents a single segment (like BEG, N1, etc.) inside the parsed object
export interface ParsedEdiSegment {
  tag: string;
  elements: string[];
}

// This is the CORRECT interface for the .toJSON() output you are getting
export interface X12_850 {
  header: string[]; // This holds the elements of the ST segment (e.g., ["850", "0001"])
  segments: ParsedEdiSegment[]; // All other segments are in this flat array
}

// These parser-level interfaces are still useful
export interface Interchange {
  groups?: FunctionalGroup[];
  functionalGroups?: FunctionalGroup[];
  FunctionalGroups?: FunctionalGroup[];
}

export interface FunctionalGroup {
  transactions?: TransactionSet[];
  transactionSets?: TransactionSet[];
  TransactionSets?: TransactionSet[];
}

export interface TransactionSet {
  toJSON?: () => any;
}