import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ResearchAgentService } from './research-agent.service';

@ApiTags('Research Agent')
@Controller('research-agent')
export class ResearchAgentController {
  constructor(private readonly researchAgentService: ResearchAgentService) {}

  @Post('ask')
  @ApiOperation({
    summary:
      'Gửi câu hỏi nghiên cứu dữ liệu XSMB cho AI Research Agent (có Policy Guard, Tool Calling & Provenance Audit)',
  })
  ask(@Body() body: { question: string; maxIterations?: number; maxToolCalls?: number }) {
    return this.researchAgentService.ask(body);
  }

  @Get('sessions')
  @ApiOperation({ summary: 'Danh sách các phiên làm việc của Research Agent' })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  listSessions(@Query('limit') limit?: string) {
    return this.researchAgentService.listSessions(limit ? Number(limit) : 20);
  }

  @Get('sessions/:id')
  @ApiOperation({ summary: 'Chi tiết phiên Agent gồm tin nhắn, tool executions và báo cáo' })
  getSession(@Param('id') id: string) {
    return this.researchAgentService.getSessionDetail(id);
  }
}
