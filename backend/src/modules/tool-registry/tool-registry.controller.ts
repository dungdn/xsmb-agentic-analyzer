import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ToolRegistryService } from './tool-registry.service';

@ApiTags('Tool Registry')
@Controller('tools')
export class ToolRegistryController {
  constructor(private readonly toolRegistry: ToolRegistryService) {}

  @Get()
  @ApiOperation({ summary: 'Danh sách toàn bộ deterministic tools đã đăng ký cho Research Agent' })
  listTools() {
    return {
      count: this.toolRegistry.listToolMetadata().length,
      tools: this.toolRegistry.listToolMetadata(),
    };
  }
}
