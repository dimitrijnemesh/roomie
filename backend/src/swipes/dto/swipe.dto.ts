import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsString, Length } from 'class-validator';

export class SwipeDto {
  @ApiProperty({ example: 'cmhx1k2b40000abcd1234efgh', description: 'id людини з картки стрічки' })
  @IsString({ message: 'Кого свайпаєш?' })
  @Length(1, 64, { message: 'Кого свайпаєш?' })
  targetId: string;

  @ApiProperty({ example: true, description: 'true — «Так», false — «Ні»' })
  @IsBoolean({ message: 'liked — true або false' })
  liked: boolean;
}
