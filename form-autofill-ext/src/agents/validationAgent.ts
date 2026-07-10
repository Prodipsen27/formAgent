export interface ValidationWarning {
  field: string;
  message: string;
  severity: 'warning' | 'error';
}

export function validateProfile(profile: any): ValidationWarning[] {
  const warnings: ValidationWarning[] = [];

  // Certificate expiry check (Mock logic: if certificate_issue_date is older than 3 years)
  if (profile.certificate_issue_date && profile.certificate_issue_date.value) {
    const issueDateStr = profile.certificate_issue_date.value;
    // Simple mock date parse - assumes YYYY-MM-DD for simplicity
    const issueDate = new Date(issueDateStr);
    if (!isNaN(issueDate.getTime())) {
      const threeYearsAgo = new Date();
      threeYearsAgo.setFullYear(threeYearsAgo.getFullYear() - 3);
      if (issueDate < threeYearsAgo) {
        warnings.push({
          field: 'certificate_issue_date',
          message: 'Certificate may be expired (issued > 3 years ago).',
          severity: 'warning'
        });
      }
    }
  }

  // Age relaxation / general check
  if (profile.dob && profile.dob.value) {
    const dobDate = new Date(profile.dob.value);
    if (!isNaN(dobDate.getTime())) {
      const ageDiffMs = Date.now() - dobDate.getTime();
      const ageDate = new Date(ageDiffMs); 
      const age = Math.abs(ageDate.getUTCFullYear() - 1970);
      if (age < 18) {
         warnings.push({
           field: 'dob',
           message: 'User is under 18. Some forms may restrict entry.',
           severity: 'warning'
         });
      }
    }
  }

  return warnings;
}
