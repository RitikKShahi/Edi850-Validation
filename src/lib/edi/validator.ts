// src/lib/edi/validator.ts

import { X12Parser } from 'node-x12';
import { EdiValidationResult, X12_850, FunctionalGroup, TransactionSet } from './types';

/**
 * Performs custom business rule validation on a parsed X12 850 object.
 * This function runs *after* the main EDI structure has been confirmed as valid.
 * @param parsed850 The simplified JSON object from the parser's .toJSON() method.
 * @returns An array of string error messages. An empty array indicates success.
 */
function validate850(parsed850: X12_850): string[] {
  const errors: string[] = [];
  const yyyymmddRegex = /^\d{8}$/;

  // --- Header-Level Business Rule Validation ---
  const begSegment = parsed850.segments.find(seg => seg.tag === 'BEG');
  if (!begSegment) {
    errors.push('Mandatory segment BEG is missing.');
  } else {
    if (!begSegment.elements[2]) {
      errors.push('Missing Purchase Order Number (BEG03).');
    }
    const poDate = begSegment.elements[4];
    if (!poDate) {
      errors.push('Missing Purchase Order Date (BEG05).');
    } else if (!yyyymmddRegex.test(poDate)) {
      errors.push(`Purchase Order Date (BEG05) has invalid format: "${poDate}". Expected YYYYMMDD.`);
    }
  }

  const dtmShipDate = parsed850.segments.find(seg => seg.tag === 'DTM' && seg.elements[0] === '002');
  if (!dtmShipDate) {
    errors.push('Missing Requested Ship Date (DTM*002).');
  } else {
    const shipDate = dtmShipDate.elements[1];
    if (!shipDate) {
      errors.push('Requested Ship Date segment (DTM*002) is missing the date value.');
    } else if (!yyyymmddRegex.test(shipDate)) {
      errors.push(`Requested Ship Date (DTM*002) has invalid format: "${shipDate}". Expected YYYYMMDD.`);
    }
  }

  const shipToParty = parsed850.segments.find(seg => seg.tag === 'N1' && seg.elements[0] === 'ST');
  if (!shipToParty) {
    errors.push('Missing Ship To party (N1*ST).');
  }
  
  // --- Line Item Detail Validation ---
  let calculatedTotalAmount = 0;
  const po1Segments = parsed850.segments.filter(seg => seg.tag === 'PO1');
  if (po1Segments.length === 0) {
    errors.push('Purchase Order must have at least one line item (PO1 segment).');
  } else {
    po1Segments.forEach((po1, index) => {
      const lineNumber = po1.elements[0] || `(unknown, at index ${index})`;

      const quantity = parseFloat(po1.elements[1]);
      if (isNaN(quantity) || quantity <= 0) {
        errors.push(`Line item ${lineNumber}: Quantity (PO102) is invalid or missing. Value: "${po1.elements[1]}".`);
      }

      const unitPrice = parseFloat(po1.elements[3]);
      if (isNaN(unitPrice) || unitPrice < 0) {
        errors.push(`Line item ${lineNumber}: Unit Price (PO104) is invalid or missing. Value: "${po1.elements[3]}".`);
      }

      if (!po1.elements[6]) {
        errors.push(`Line item ${lineNumber}: Product/Service ID (PO107) is missing.`);
      }
      
      if (!isNaN(quantity) && !isNaN(unitPrice)) {
          calculatedTotalAmount += quantity * unitPrice;
      }

      const po1IndexInMainArray = parsed850.segments.findIndex(s => s === po1);
      const nextSegment = parsed850.segments[po1IndexInMainArray + 1];

      if (!nextSegment || nextSegment.tag !== 'PID') {
        errors.push(`Line item ${lineNumber}: Corresponding PID segment is missing.`);
      }

      const segmentAfterPid = parsed850.segments[po1IndexInMainArray + 2];
      if (segmentAfterPid && segmentAfterPid.tag === 'PO4') {
          const pack = parseFloat(segmentAfterPid.elements[0]);
          if (isNaN(pack) || pack <= 0) {
              errors.push(`Line item ${lineNumber}: PO4 Pack (PO401) is invalid. Value: "${segmentAfterPid.elements[0]}".`);
          }
      }
    });
  }

  // --- Summary-Level Validation ---
  const cttSegment = parsed850.segments.find(seg => seg.tag === 'CTT');
  if (!cttSegment) {
      errors.push('Mandatory summary segment CTT is missing.');
  } else {
      const declaredLineItemCount = parseInt(cttSegment.elements[0], 10);
      if (isNaN(declaredLineItemCount)) {
          errors.push(`CTT01 has an invalid non-numeric value: "${cttSegment.elements[0]}".`);
      } else if (declaredLineItemCount !== po1Segments.length) {
          errors.push(`Line item count mismatch. CTT01 declares ${declaredLineItemCount} lines, but ${po1Segments.length} PO1 segments were found.`);
      }
  }
  
  // --- FIX IS HERE ---
  // Rule: AMT must match the calculated total. Check for both 'TT' and '1' as valid qualifiers.
  const amtTotalSegment = parsed850.segments.find(seg => seg.tag === 'AMT' && (seg.elements[0] === 'TT' || seg.elements[0] === '1'));
  if (!amtTotalSegment) {
      errors.push('Monetary total segment (AMT*TT or AMT*1) is missing.');
  } else {
      const declaredTotalAmount = parseFloat(amtTotalSegment.elements[1]);
      if (isNaN(declaredTotalAmount)) {
          errors.push(`AMT02 has an invalid non-numeric value: "${amtTotalSegment.elements[1]}".`);
      } else {
          const difference = Math.abs(declaredTotalAmount - calculatedTotalAmount);
          if (difference > 0.01) {
              errors.push(`Total amount mismatch. AMT segment declares ${declaredTotalAmount.toFixed(2)}, but calculated total is ${calculatedTotalAmount.toFixed(2)}.`);
          }
      }
  }
  
  return errors;
}

/**
 * Parses and validates a raw EDI X12 string to ensure it is a structurally sound 850 Purchase Order.
 */
export async function validateEdi(ediString: string): Promise<EdiValidationResult> {
  // ... the rest of the validateEdi function remains the same ...
  if (!ediString) {
    return { isValid: false, message: 'No EDI data provided.' };
  }

  try {
    let cleanedEdiString = ediString.trim().replace(/\r\n|\r/g, '\n');
    if (!cleanedEdiString.endsWith('\n')) {
      cleanedEdiString += '\n';
    }

    const parser = new X12Parser(true);
    const interchange = parser.parse(cleanedEdiString) as any;

    if (!interchange.header || !interchange.trailer) {
      return {
        isValid: false,
        message: 'EDI parsing failed. Missing ISA or IEA segment.',
        error: 'The document is not a valid X12 interchange. This may be due to a missing IEA terminator.'
      };
    }
    
    const isaControlNumber = interchange.header.elements[12]?.value.trim();
    const ieaControlNumber = interchange.trailer.elements[1]?.value.trim();
    if (isaControlNumber !== ieaControlNumber) {
      return {
        isValid: false,
        message: 'Interchange control number mismatch.',
        error: `ISA13 is "${isaControlNumber}" but IEA02 is "${ieaControlNumber}".`
      };
    }

    const functionalGroups: FunctionalGroup[] | undefined =
      interchange.groups || interchange.functionalGroups || interchange.FunctionalGroups;
    const declaredGroupCount = parseInt(interchange.trailer.elements[0]?.value, 10);
    const actualGroupCount = functionalGroups?.length ?? 0;
    if (declaredGroupCount !== actualGroupCount) {
      return {
        isValid: false,
        message: 'Interchange functional group count mismatch.',
        error: `IEA01 declares ${declaredGroupCount} functional groups, but ${actualGroupCount} were found.`
      };
    }

    if (!functionalGroups || functionalGroups.length === 0) {
      return {
        isValid: false,
        message: 'EDI parsing failed. No functional groups (GS segment) found.',
        error: 'The document may be malformed or is not an X12 file.'
      };
    }

    const firstFunctionalGroup = functionalGroups[0];

    if (!firstFunctionalGroup.header || !firstFunctionalGroup.trailer) {
      return {
        isValid: false,
        message: 'EDI parsing failed. Missing GS or GE segment.',
        error: 'The functional group is incomplete.'
      };
    }

    const functionalIdCode = firstFunctionalGroup.header.elements[0]?.value;
    if (functionalIdCode !== 'PO') {
      return {
        isValid: false,
        message: 'Functional group is not for Purchase Orders.',
        error: `Expected functional ID code "PO" in GS01, but found "${functionalIdCode}".`
      };
    }

    const gsControlNumber = firstFunctionalGroup.header.elements[5]?.value.trim();
    const geControlNumber = firstFunctionalGroup.trailer.elements[1]?.value.trim();
    if (gsControlNumber !== geControlNumber) {
      return {
        isValid: false,
        message: 'Functional group control number mismatch.',
        error: `GS06 is "${gsControlNumber}" but GE02 is "${geControlNumber}".`
      };
    }
    
    const transactionSets: TransactionSet[] | undefined =
      firstFunctionalGroup.transactions || firstFunctionalGroup.transactionSets || firstFunctionalGroup.TransactionSets;
    const declaredTxCount = parseInt(firstFunctionalGroup.trailer.elements[0]?.value, 10);
    const actualTxCount = transactionSets?.length ?? 0;
    if (declaredTxCount !== actualTxCount) {
      return {
        isValid: false,
        message: 'Functional group transaction set count mismatch.',
        error: `GE01 declares ${declaredTxCount} transaction sets, but ${actualTxCount} were found.`
      };
    }

    if (!transactionSets || transactionSets.length === 0) {
      return {
        isValid: false,
        message: 'EDI parsing failed. Could not find a valid transaction set (ST segment).',
        error: 'The document may be malformed or empty within the functional group.'
      };
    }

    const firstTransactionSet = transactionSets[0];
    
    if (!firstTransactionSet.header || !firstTransactionSet.trailer) {
        return {
          isValid: false,
          message: 'EDI parsing failed. Missing ST or SE segment.',
          error: 'The transaction set is incomplete.'
        };
    }

    const transactionIdCode = firstTransactionSet.header.elements[0]?.value;
    if (transactionIdCode !== '850') {
        return { 
            isValid: false, 
            message: `Unsupported transaction type: ${transactionIdCode}. Expected 850.` 
        };
    }

    const stControlNumber = firstTransactionSet.header.elements[1]?.value.trim();
    const seControlNumber = firstTransactionSet.trailer.elements[1]?.value.trim();
    if (stControlNumber !== seControlNumber) {
        return {
          isValid: false,
          message: 'Transaction set control number mismatch.',
          error: `ST02 is "${stControlNumber}" but SE02 is "${seControlNumber}".`
        };
    }

    const declaredSegmentCount = parseInt(firstTransactionSet.trailer.elements[0]?.value, 10);
    const actualSegmentCount = firstTransactionSet.segments.length + 2;
    if (declaredSegmentCount !== actualSegmentCount) {
        return {
          isValid: false,
          message: 'Transaction set segment count mismatch.',
          error: `SE01 declares ${declaredSegmentCount} segments, but ${actualSegmentCount} were found.`
        };
    }

    const parsed850 = firstTransactionSet.toJSON() as X12_850;

    if (!parsed850 || !parsed850.header) {
      return {
        isValid: false,
        message: 'EDI parsing failed. The parsed transaction set is malformed.',
        error: 'The result of .toJSON() was missing the expected "header" property.'
      };
    }

    const validationErrors = validate850(parsed850);

    if (validationErrors.length > 0) {
      return {
        isValid: false,
        message: 'The EDI 850 failed custom business rule validation.',
        error: validationErrors.join(' | ')
      };
    }

    return {
      isValid: true,
      message: 'EDI 850 file is valid and passes all business rule checks.',
      parsedData: parsed850
    };

  } catch (error: any) {
    console.error('EDI parsing failed with an exception:', error);
    return {
      isValid: false,
      message: 'EDI parsing failed. The file may have syntax errors or be malformed.',
      error: error.message
    };
  }
}