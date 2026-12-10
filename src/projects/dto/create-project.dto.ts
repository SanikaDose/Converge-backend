import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  ValidateNested,
} from "class-validator";

import { RelatedRepositoryDto } from "./related-repository.dto";

import { Type } from "class-transformer";
import { PROJECT_TYPES, PHASE_DISCIPLINES, FINANCIAL_YEARS } from "../../constants/enums";
import { Config } from "../../config/config";
import type { PhaseDiscipline, ProjectCharter, ProjectType, WeekDay } from "../../utils/types";

export class CreateProjectDto {

  @IsString()
  @IsNotEmpty()
  name: string;

  /** Project code for repo naming (e.g. "VI53"). Letters, digits and hyphens
   *  only, since it becomes part of a Gitea repository name. Optional at the API
   *  level (the UI requires it) so an older frontend without the field can still
   *  create projects — a missing code just means no repos are provisioned. */
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9-]+$/, { message: "code may contain only letters, digits and hyphens" })
  code?: string;

  @IsIn(PROJECT_TYPES)
  type: ProjectType;

  /** Which named template to generate phases/tasks from. Omitted → the default. */
  @IsUUID()
  @IsOptional()
  templateId?: string;

  @IsIn(FINANCIAL_YEARS)
  @IsOptional()
  financialYear?: string;

  @IsArray()
  @IsIn(PHASE_DISCIPLINES, { each: true })
  @IsOptional()
  disciplines?: PhaseDiscipline[];

  @IsString()
  @IsNotEmpty()
  customer: string;

  @IsString()
  @IsOptional()
  location?: string | null;

  @IsString()
  @IsOptional()
  owner?: string | null;

  @IsDateString()
  startDate: string;

  @IsDateString()
  endDate: string;

  @IsArray()
  @ArrayMaxSize(Config.MAX_WEEK_OFF_DAYS)
  @IsOptional()
  weekOff?: WeekDay[];

  @IsArray()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => RelatedRepositoryDto)
  relatedRepositories?: RelatedRepositoryDto[];

  /** Standard Project Charter (sections 02–08). Required for Solution projects
   * (enforced in the UI); Products omit it. Stored as-is in a jsonb column, so
   * it's kept as a whole object rather than validated field-by-field here. */
  @IsObject()
  @IsOptional()
  charter?: ProjectCharter | null;
}
