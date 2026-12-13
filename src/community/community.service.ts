import { BadRequestException, ForbiddenException, Injectable, NotAcceptableException, NotFoundException } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import mongoose, { FilterQuery, Model } from 'mongoose';
import { Board } from 'schema/board.schema';
import { JwtPayload } from 'src/common/types/jwtpayloadtype';
import { createBoardReqDTO } from './dto/req/createBoard.req.dto';
import { Express } from 'express';
import { CommonService } from 'src/common/common.service';
import { getAllBoardsResDTO } from './dto/res/getAllBoards.res.dto';
import { Comment } from 'schema/comment.schema';
import { getBoardDetailResDTO } from './dto/res/getBoardDetail.res.dto';
import { updateBoardReqDTO } from './dto/req/updateBoard.req.dto';
import { createCommentReqDTO } from './dto/req/createComment.req.dto';
import { CommentNode } from './interfaces/commentNode.interface';
import { user } from 'schema/user.schema';
import { updateCommentReqDTO } from './dto/req/uodateComment.req.dto';
import { CommentNodeResDTO } from './dto/res/getComments.res.dto';
import { LevelService } from 'src/level/level.service';
import { CreateWithExpResDTO } from 'src/level/dto/res/expResult.res.dto';

@Injectable()
export class CommunityService {
    constructor(
        @InjectModel('board')
        private readonly boardModel: Model<Board>,
        private readonly commonService: CommonService,
        @InjectModel('comment')
        private readonly commentModel: Model<Comment>,
        @InjectModel('user')
        private readonly userModel: Model<user>,
        @InjectConnection() private readonly connection: mongoose.Connection,
        private readonly levelService: LevelService,
    ) { }

    async createBoard(user: JwtPayload, dto: createBoardReqDTO, Images: Express.Multer.File[]): Promise<CreateWithExpResDTO> {

        //이미지 s3에 업로드
        const ImageUrls = [];

        for (const image of Images) {
            const url = await this.commonService.uploadImageFileToS3(
                'images/board/',
                image.originalname,
                image,
            );
            ImageUrls.push(url);
        }

        const board = await this.boardModel.create({
            userId: user.id,
            category: dto.category,
            title: dto.title,
            body: dto.body,
            ImageUrls: ImageUrls
        });

        const exp = await this.levelService.grantForBoard(user.id, board);
        return { exp };
    }

    async getAllBoards(page?: number, limit?: number, category?: string): Promise<getAllBoardsResDTO> {

        if (limit >= 500) {
            throw new BadRequestException('limit은 500개를 초과할 수 없습니다.');
        }

        // lastPage는 실제 목록과 동일한 조건으로 카운트해야 정확하다.
        // (필터 없는 countDocuments()는 다른 카테고리/삭제 글까지 세어 페이지 수가 과다 계산됨)
        let countFilter: FilterQuery<Board> = { isDeleted: false };

        if (category == 'ranking') {
            const sevenDaysAgo = new Date();
            sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 8);
            countFilter = { isDeleted: false, createdAt: { $gte: sevenDaysAgo } };
        } else if (category && category != 'all') {
            countFilter = { isDeleted: false, category: category };
        }

        const total = await this.boardModel.countDocuments(countFilter);
        const lastPage = Math.ceil(total / limit);

        let boards;

        if (category == 'all' || category == undefined) {
            boards = await this.boardModel.find({ isDeleted: false })
            .skip((page - 1) * limit)
            .limit(limit)
            .sort({ createdAt: -1 })
            .select('_id category title body likeCount viewCount commentCount ImageUrls createdAt updatedAt')
            .populate({ path: 'userId', select: 'nickname profileImageUrl level' })
        } else if (category == 'ranking') {
            const sevenDaysAgo = new Date();
            sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 8);
            
            boards = await this.boardModel.find({ 
                isDeleted: false,
                createdAt: { $gte: sevenDaysAgo }
            })
            .skip((page - 1) * limit)
            .limit(limit)
            .sort({ likeCount: -1 })
            .select('_id category title body likeCount viewCount commentCount ImageUrls createdAt updatedAt')
            .populate({ path: 'userId', select: 'nickname profileImageUrl level' })
        } else {
            boards = await this.boardModel.find({ isDeleted: false })
            .skip((page - 1) * limit)
            .limit(limit)
            .where({ category: category })
            .sort({ createdAt: -1 })
            .select('_id category title body likeCount viewCount commentCount ImageUrls createdAt updatedAt')
            .populate({ path: 'userId', select: 'nickname profileImageUrl level' })
        }

        return {
            lastPage: lastPage,
            boards: boards,
        };
    }

    async getBoardDetail(boardId: string, userId?: string): Promise<getBoardDetailResDTO> {

        const board = await this.boardModel.findById(boardId)
            .where({ isDeleted: false })
            .select('_id category title body likeCount likeUserIds viewCount commentCount ImageUrls createdAt updatedAt isDeleted deletedAt')
            .populate({ path: 'userId', select: 'nickname profileImageUrl level' })

        if (!board) {
            throw new NotFoundException();
        }

        await this.boardModel.findByIdAndUpdate(boardId, { $inc: { viewCount: 1 } });

        // 로그인한 유저가 좋아요를 눌렀는지 여부 (비로그인 시 false)
        const isLiked = userId ? board.likeUserIds.includes(userId) : false;

        return { ...board.toObject(), isLiked } as unknown as getBoardDetailResDTO;
    }

    async updateBoard(user: JwtPayload, boardId: string, dto: updateBoardReqDTO, Images: Express.Multer.File[]): Promise<void> {
        const board = await this.boardModel.findById(boardId);

        if (!board) {
            throw new NotFoundException();
        }

        if (board.isDeleted) {
            throw new NotAcceptableException('삭제된 게시글입니다.');
        }

        if (String(board.userId) != user.id) {
            throw new ForbiddenException('게시글 수정 권한 없음');
        }

        const ImagesUrls = dto.ImageUrls;

        for (const image of Images) {
            const url = await this.commonService.uploadImageFileToS3(
                'images/board/',
                image.originalname,
                image,
            );

            if (url instanceof Error) {
                throw new Error('게시글 업데이트 중 S3 이미지 업로드 실패');
            }

            ImagesUrls.push(url);
        }

        await this.boardModel.findByIdAndUpdate(boardId, {
            category: dto.category,
            title: dto.title,
            body: dto.body,
            ImageUrls: ImagesUrls,
        });

        return
    }

    async deleteBoard(user: JwtPayload, boardId: string): Promise<void> {
        const board = await this.boardModel.findById(boardId);

        if (!board) {
            throw new NotFoundException();
        }

        if (board.isDeleted) {
            throw new NotAcceptableException('삭제된 게시글입니다.');
        }

        if (String(board.userId) != user.id) {
            throw new ForbiddenException('게시글 삭제 권한 없음');
        }

        await this.boardModel.findByIdAndUpdate(boardId, { isDeleted: true, deletedAt: new Date() });

        await this.levelService.revokeForBoard(boardId);
        return
    }

    async addBoardLike(user: JwtPayload, boardId: string): Promise<void> {
        const board = await this.boardModel.findById(boardId);

        if (!board) {
            throw new NotFoundException();
        }

        if (board.isDeleted) {
            throw new NotAcceptableException('삭제된 게시글입니다.');
        }

        if (board.likeUserIds.includes(user.id)) {
            throw new BadRequestException('이미 좋아요를 누른 게시글입니다.');
        }

        await this.boardModel.findByIdAndUpdate(boardId, { $inc: { likeCount: 1 }, $push: { likeUserIds: user.id } });

        await this.levelService.grantForBoardLike(String(board.userId), boardId, user.id);
        return
    }

    async deleteBoardLike(user: JwtPayload, boardId: string): Promise<void> {
        const board = await this.boardModel.findById(boardId);

        if (!board) {
            throw new NotFoundException();
        }

        if (board.isDeleted) {
            throw new NotAcceptableException('삭제된 게시글입니다.');
        }

        if (!board.likeUserIds.includes(user.id)) {
            throw new BadRequestException('좋아요를 누른 게시글이 아닙니다.');
        }

        await this.boardModel.findByIdAndUpdate(boardId, { $inc: { likeCount: -1 }, $pull: { likeUserIds: user.id } });

        return
    }

    async createComment(user: JwtPayload, boardId: string, dto: createCommentReqDTO): Promise<CreateWithExpResDTO> {

        const board = await this.boardModel.findById(boardId);

        if (!board || board.isDeleted) {
            throw new NotAcceptableException('게시글을 찾을 수 없거나 삭제되었습니다.');
        }

        // 2. 저장할 댓글 데이터 기본 구조
        const newCommentData: any = {
            boardId: boardId,
            userId: user.id,
            body: dto.body,
            parentCommentId: null,
            depth: 0,
            isDeleted: false,
        };


        if (dto.parentCommentId) {

            const parentComment = await this.commentModel.findById(dto.parentCommentId);

            if (!parentComment || parentComment.isDeleted) {
                throw new NotAcceptableException('부모 댓글을 찾을 수 없거나 삭제되었습니다.');
            }


            newCommentData.parentCommentId = dto.parentCommentId;
            newCommentData.depth = parentComment.depth + 1;
        }

        const comment = await this.commentModel.create(newCommentData);

        await this.boardModel.findByIdAndUpdate(boardId, { $inc: { commentCount: 1 } });

        const exp = await this.levelService.grantForComment(user.id, comment, String(board.userId));
        return { exp };
    }

    async getComments(user: JwtPayload | undefined, boardId: string): Promise<CommentNodeResDTO[]> {

        const allCommentsData = await this.commentModel.find({ boardId: boardId })
            .select('_id userId body likeCount likeUserIds parentCommentId depth createdAt updatedAt isDeleted deletedAt')
            .populate({ path: 'userId', select: '_id nickname profileImageUrl level' })
            .sort({ createdAt: 'asc' })
            .lean(); 

        
        const allComments = allCommentsData as unknown as CommentNode[];

        
        const commentMap = new Map<string, CommentNode>();
        const commentTree: CommentNode[] = []; // 1차 댓글만 담을 배열

        
        allComments.forEach(comment => {
            comment.replies = [];
            // 로그인한 유저가 좋아요를 눌렀는지 여부 (답글 포함 모든 노드에 세팅)
            comment.isLiked = user ? comment.likeUserIds.includes(user.id) : false;
            commentMap.set(comment._id.toString(), comment);
        });

        // 2차 순회: 부모-자식 관계 연결 (트리 조립)
        allComments.forEach(comment => {
            if (comment.parentCommentId) {
                const parent = commentMap.get(comment.parentCommentId.toString());

                if (parent) {
                    parent.replies.push(comment);
                }
                // (부모가 삭제되었거나 없는 경우는 무시됨)

            } else {
                
                commentTree.push(comment);
            }
        });

        // 1차 댓글 목록만 '최신순(desc)'으로 다시 정렬
        const sortedCommentTree = commentTree.sort((a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime()
        );

        return sortedCommentTree;
    }

    async deleteComment(user: JwtPayload, boardId: string, commentId: string): Promise<void> {

        const comment = await this.commentModel.findById(commentId);

        if (!comment) {
            throw new NotFoundException();
        }
        
        if (comment.isDeleted) {
            throw new NotAcceptableException('삭제된 댓글입니다.');
        }

        if (String(comment.userId) != user.id) {
            throw new ForbiddenException('댓글 삭제 권한 없음');
        }
        
        await this.commentModel.findByIdAndUpdate(commentId, { isDeleted: true, deletedAt: new Date() });

        await this.levelService.revokeForComment(commentId);
    }

    async updateComment(user: JwtPayload, boardId: string, commentId: string, dto: updateCommentReqDTO): Promise<void> {
        const comment = await this.commentModel.findById(commentId); 
    
        if (!comment) {
            throw new NotFoundException();
        }
        
        if (comment.isDeleted) {
            throw new NotAcceptableException('삭제된 댓글입니다.');
        }
        
        if (String(comment.userId) != user.id) {
            throw new ForbiddenException('댓글 수정 권한 없음');
        }
        
        await this.commentModel.findByIdAndUpdate(commentId, { body: dto.body });
    }

    async addCommentLike(user: JwtPayload, boardId: string, commentId: string): Promise<void> {
        const comment = await this.commentModel.findById(commentId);
        
        if (!comment) {
            throw new NotFoundException();
        }
        
        if (comment.isDeleted) {
            throw new NotAcceptableException('삭제된 댓글입니다.');
        }
        
        if (comment.likeUserIds.includes(user.id)) {
            throw new BadRequestException('이미 좋아요를 누른 댓글입니다.');
        }
        
        await this.commentModel.findByIdAndUpdate(commentId, { $inc: { likeCount: 1 }, $push: { likeUserIds: user.id } });
    }

    async deleteCommentLike(user: JwtPayload, boardId: string, commentId: string): Promise<void> {
        const comment = await this.commentModel.findById(commentId);
        
        if (!comment) {
            throw new NotFoundException();
        }
        
        if (comment.isDeleted) {
            throw new NotAcceptableException('삭제된 댓글입니다.');
        }
        
        if (!comment.likeUserIds.includes(user.id)) {
            throw new BadRequestException('좋아요를 누른 댓글이 아닙니다.');
        }
        
        await this.commentModel.findByIdAndUpdate(commentId, { $inc: { likeCount: -1 }, $pull: { likeUserIds: user.id } });
    }
}
