export interface UserProfile {
  [key: string]: string | number | boolean;
}

export const testProfile: UserProfile = {
  first_name: "Jane",
  last_name: "Doe",
  full_name: "Jane Doe",
  dob: "1990-05-15",
  gender: "Female",
  ssn: "123-456-7890",
  email: "jane.doe@example.com",
  phone: "555-019-8234",
  street_address: "123 Main Street, Apt 4B",
  city: "San Francisco",
  state: "CA",
  zip_code: "94105",
  company: "Tech Corp Inc.",
  job_title: "Senior Software Engineer",
  department: "Engineering",
  university: "State University",
  degree: "B.S. Computer Science",
  graduation_year: "2012"
};
