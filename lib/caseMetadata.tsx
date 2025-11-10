import React from 'react';

type CaseMetadataValue = {
  caseNumber: string;
  setCaseNumber: (value: string) => void;
  ensureCaseNumber: () => void;
  resetCaseNumber: () => void;
};

const CaseMetadataContext = React.createContext<CaseMetadataValue | undefined>(undefined);

const formatDateKey = (date: Date): string => {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}${month}${day}`;
};

export const generateCaseNumber = (prefix = 'HD'): string => {
  const dateKey = formatDateKey(new Date());
  const sequence = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${dateKey}-${sequence}`;
};

export const CaseMetadataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [caseNumber, setCaseNumberState] = React.useState('');

  const setCaseNumber = React.useCallback((value: string) => {
    setCaseNumberState((value || '').trim());
  }, []);

  const resetCaseNumber = React.useCallback(() => {
    setCaseNumberState('');
  }, []);

  const ensureCaseNumber = React.useCallback(() => {
    setCaseNumberState((previous) => previous || generateCaseNumber());
  }, []);

  const value = React.useMemo(
    () => ({
      caseNumber,
      setCaseNumber,
      ensureCaseNumber,
      resetCaseNumber,
    }),
    [caseNumber, setCaseNumber, ensureCaseNumber, resetCaseNumber],
  );

  return (
    <CaseMetadataContext.Provider value={value}>
      {children}
    </CaseMetadataContext.Provider>
  );
};

export const useCaseMetadata = (): CaseMetadataValue => {
  const context = React.useContext(CaseMetadataContext);
  if (!context) {
    throw new Error('useCaseMetadata must be used within CaseMetadataProvider');
  }
  return context;
};

