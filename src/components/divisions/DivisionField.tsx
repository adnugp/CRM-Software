import type { Control, FieldPath, FieldValues } from 'react-hook-form';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useWorkspace } from '@/contexts/WorkspaceContext';

interface DivisionFieldProps<T extends FieldValues> {
  control: Control<T>;
  name: FieldPath<T>;
}

/**
 * "Division" select for record forms. Renders nothing when the company has no
 * divisions, so single-business customers never see the concept. "No division"
 * saves an empty division, for records that belong to the company as a whole.
 */
const NO_DIVISION = '__none';

export function DivisionField<T extends FieldValues>({ control, name }: DivisionFieldProps<T>) {
  const { divisions } = useWorkspace();
  if (divisions.length === 0) return null;

  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>Division</FormLabel>
          <Select
            onValueChange={value => field.onChange(value === NO_DIVISION ? '' : value)}
            value={field.value || NO_DIVISION}
          >
            <FormControl>
              <SelectTrigger>
                <SelectValue placeholder="Select division" />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              <SelectItem value={NO_DIVISION}>No division</SelectItem>
              {divisions.map(division => (
                <SelectItem key={division.id} value={division.id}>
                  {division.name} ({division.code})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
