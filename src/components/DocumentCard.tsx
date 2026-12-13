import React, { useState, useRef } from 'react';
import { API_BASE_URL } from '../config';
import { downloadDocument } from '../utils/download';
import { 
  Folder, 
  FileText, 
  Image as ImageIcon, 
  Video as VideoIcon, 
  Link as LinkIcon, 
  File, 
  Heart, 
  Download, 
  Trash2, 
  Eye, 
  ExternalLink, 
  Share2, 
  Edit3, 
  Loader2, 
  MoreVertical,
  Copy
} from 'lucide-react';
import { hapticSelection, hapticSuccess } from '../utils/haptics';
import { renderFileIcon, getFileIconClass, getFileCategory } from '../utils/fileType';
import { FolderHoverCard } from './FolderHoverCard';
import { renderMarkdown } from '../utils/markdown';

interface DocumentCardProps {
  item: any; // document or folder
  isFolder: boolean;
  onNavigate: (id: string) => void;
  onPreview: (doc: any) => void;
  onToggleFavorite?: (id: string, currentFav: number) => void;
  onDelete: (id: string, isFolder: boolean) => void;
  onRename?: (id: string, isFolder: boolean, currentName: string) => void;
  onMoveItem?: (itemId: string, isFolderItem: boolean, targetFolderId: string | null) => void;
  onShare?: (doc: any) => void;
  onOpenItemSheet?: (item: any, isFolder: boolean) => void;
  onUploadFiles?: (files: FileList | File[], parentId?: string | null) => Promise<void>;
  onCopyImage?: (item: any) => void;
  onPrefetchFolder?: (folderId: string) => void;
}

const CardMarkdownExcerpt = React.memo(function CardMarkdownExcerpt({ source }: { source: string }) {
  const html = renderMarkdown(source.slice(0, 8192).trim(), {
    ALLOWED_TAGS: [
      'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'br', 'strong', 'em', 'b', 'i', 'del',
      'ul', 'ol', 'li', 'blockquote', 'code', 'pre', 'hr', 'a', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
    ],
    ALLOWED_ATTR: [],
    ALLOW_ARIA_ATTR: false,
    ALLOW_DATA_ATTR: false,
  });

  return <div className="card-text-preview card-markdown-preview" dangerouslySetInnerHTML={{ __html: html }} />;
});

export const DocumentCard: React.FC<DocumentCardProps> = ({
  item,
  isFolder,
  onNavigate,
  onPreview,
  onToggleFavorite,
  onDelete,
  onRename,
  onMoveItem,
  onShare,
  onOpenItemSheet,
  onUploadFiles,
  onCopyImage,
  onPrefetchFolder,
}) => {
  const [isDragOver, setIsDragOver] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isDropSuccess, setIsDropSuccess] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isFolderHovered, setIsFolderHovered] = useState(false);
  const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);
  const folderCardRef = useRef<HTMLDivElement>(null);
  const hoverTimerRef = useRef<NodeJS.Timeout | null>(null);
  const leaveTimerRef = useRef<NodeJS.Timeout | null>(null);
  const touchTimerRef = useRef<NodeJS.Timeout | null>(null);
  const touchStartPosRef = useRef<{ x: number; y: number } | null>(null);

  const handleMouseEnterFolder = () => {
    if (onPrefetchFolder) {
      onPrefetchFolder(item.id);
    }
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    hoverTimerRef.current = setTimeout(() => {
      if (folderCardRef.current) {
        setAnchorRect(folderCardRef.current.getBoundingClientRect());
      }
      setIsFolderHovered(true);
    }, 180);
  };

  const handleMouseEnterFile = () => {
    if (item.type === 'image') {
      const img = new Image();
      img.src = `${API_BASE_URL}/api/documents/${item.id}/download`;
    }
  };

  const handleMouseLeaveFolder = () => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    leaveTimerRef.current = setTimeout(() => {
      setIsFolderHovered(false);
      setAnchorRect(null);
    }, 220);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (!onOpenItemSheet) return;
    const touch = e.touches[0];
    if (!touch) return;

    // Android edge gesture exclusion: touches near edges (< 45px or > width - 45px) are system back gestures
    if (touch.clientX > window.innerWidth - 45 || touch.clientX < 45) {
      return;
    }

    touchStartPosRef.current = { x: touch.clientX, y: touch.clientY };

    touchTimerRef.current = setTimeout(() => {
      hapticSelection();
      onOpenItemSheet(item, isFolder);
    }, 600);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchTimerRef.current || !touchStartPosRef.current) return;
    const touch = e.touches[0];
    if (!touch) return;
    const dx = Math.abs(touch.clientX - touchStartPosRef.current.x);
    const dy = Math.abs(touch.clientY - touchStartPosRef.current.y);
    if (dx > 10 || dy > 10) {
      if (touchTimerRef.current) {
        clearTimeout(touchTimerRef.current);
        touchTimerRef.current = null;
      }
    }
  };

  const handleTouchEnd = () => {
    if (touchTimerRef.current) {
      clearTimeout(touchTimerRef.current);
      touchTimerRef.current = null;
    }
    touchStartPosRef.current = null;
  };

  const handleDownloadClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isDownloading) return;
    setIsDownloading(true);
    await downloadDocument(`${API_BASE_URL}/api/documents/${item.id}/download`, item.name);
    setIsDownloading(false);
  };

  const handleDragStart = (e: React.DragEvent) => {
    const payload = JSON.stringify({
      id: item.id,
      isFolder: isFolder
    });
    e.dataTransfer.setData('application/x-keepspace-item', payload);
    e.dataTransfer.setData('text/plain', payload);
    e.dataTransfer.effectAllowed = 'move';
    requestAnimationFrame(() => {
      setIsDragging(true);
    });
  };

  const handleDragEnd = () => {
    setIsDragging(false);
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (isFolder) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
    }
  };

  const handleDragEnter = (e: React.DragEvent) => {
    if (isFolder) {
      setIsDragOver(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (isFolder) {
      setIsDragOver(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (isFolder) {
      e.stopPropagation();
      setIsDragOver(false);

      // Check if external files were dropped directly onto this folder
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        if (onUploadFiles) {
          onUploadFiles(e.dataTransfer.files, item.id);
        }
        return;
      }

      // Handle internal card move
      try {
        const rawData = e.dataTransfer.getData('application/x-keepspace-item') || e.dataTransfer.getData('text/plain');
        if (!rawData) return;
        const draggedData = JSON.parse(rawData);
        if (draggedData.id === item.id && draggedData.isFolder === isFolder) {
          return;
        }
        setIsDropSuccess(true);
        setTimeout(() => setIsDropSuccess(false), 500);
        hapticSuccess();
        if (onMoveItem) {
          onMoveItem(draggedData.id, draggedData.isFolder, item.id);
        }
      } catch (err) {
        console.error(err);
      }
    }
  };
  // Format sizes
  const formatSize = (bytes: number | null) => {
    if (bytes === null || bytes === undefined) return '';
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const formatDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    } catch (e) {
      return dateStr;
    }
  };

  if (isFolder) {
    return (
      <div 
        ref={folderCardRef}
        className={`card-item card-folder ${isFolderHovered ? 'folder-card-hovered' : ''} ${isDragging ? 'is-dragging' : ''} ${isDragOver ? 'drag-over' : ''} ${isDropSuccess ? 'drop-success' : ''}`} 
        onClick={() => onNavigate(item.id)}
        draggable={true}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragOver={handleDragOver}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onMouseEnter={handleMouseEnterFolder}
        onMouseLeave={handleMouseLeaveFolder}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onTouchMove={handleTouchMove}
        onTouchCancel={handleTouchEnd}
      >
        <FolderHoverCard 
          folderId={item.id} 
          folderName={item.name} 
          isOpen={isFolderHovered} 
          onNavigate={onNavigate}
          onMouseEnter={handleMouseEnterFolder}
          onMouseLeave={handleMouseLeaveFolder}
          position="bottom"
          anchorRect={anchorRect}
        />
        <div className="card-icon-row">
          <div className="card-icon-box icon-folder">
            <Folder size={24} />
          </div>
          <div className="card-actions">
            {onOpenItemSheet && (
              <button 
                className="card-more-btn" 
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenItemSheet(item, true);
                }}
                title="Options"
              >
                <MoreVertical size={16} />
              </button>
            )}
            {onRename && (
              <button 
                className="card-action-btn" 
                onClick={(e) => {
                  e.stopPropagation();
                  onRename(item.id, true, item.name);
                }}
                title="Rename Directory"
              >
                <Edit3 size={16} />
              </button>
            )}
            <button 
              className="card-action-btn" 
              onClick={(e) => {
                e.stopPropagation();
                onDelete(item.id, true);
              }}
              title="Delete Directory"
            >
              <Trash2 size={16} />
            </button>
          </div>
        </div>
        <div className="card-info">
          <span className="card-name" title={item.name}>{item.name}</span>
          <div className="card-meta">
            <span>Directory</span>
            <span className="card-meta-dot"></span>
            <span>{formatDate(item.created_at)}</span>
          </div>
        </div>
      </div>
    );
  }

  // Get matching icon based on type and extension
  const getIcon = () => {
    return renderFileIcon(item.name, item.mime_type, isFolder ? 'folder' : item.type, 24);
  };

  const getIconClass = () => {
    return getFileIconClass(item.name, item.mime_type, isFolder ? 'folder' : item.type);
  };

  const fileCategory = getFileCategory(item.name, item.mime_type, item.type);
  const isTextOrMd = 
    item.type !== 'image' && 
    item.type !== 'video' && 
    item.type !== 'link' && 
    item.type !== 'pdf' && 
    (
      fileCategory === 'markdown' ||
      item.name?.toLowerCase().endsWith('.txt') ||
      item.name?.toLowerCase().endsWith('.json') ||
      item.name?.toLowerCase().endsWith('.csv') ||
      item.name?.toLowerCase().endsWith('.log') ||
      item.name?.toLowerCase().endsWith('.yaml') ||
      item.name?.toLowerCase().endsWith('.yml') ||
      item.mime_type?.startsWith('text/') ||
      Boolean(item.extracted_text)
    );

  return (
    <div 
      className={`card-item card-file ${isDragging ? 'is-dragging' : ''}`} 
      onClick={() => onPreview(item)}
      onMouseEnter={handleMouseEnterFile}
      draggable={true}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onTouchMove={handleTouchMove}
      onTouchCancel={handleTouchEnd}
    >
      <div className="card-icon-row">
        <div className={`card-icon-box ${getIconClass()}`}>
          {getIcon()}
        </div>
        <div className="card-actions">
          {onOpenItemSheet && (
            <button 
              className="card-more-btn" 
              onClick={(e) => {
                e.stopPropagation();
                onOpenItemSheet(item, false);
              }}
              title="Options"
            >
              <MoreVertical size={16} />
            </button>
          )}
          {onToggleFavorite && (
            <button 
              className={`card-favorite-btn ${item.favorite === 1 ? 'active' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(item.id, item.favorite);
              }}
              title={item.favorite === 1 ? "Remove from Favorites" : "Add to Favorites"}
            >
              <Heart size={16} fill={item.favorite === 1 ? "#ef4444" : "none"} />
            </button>
          )}
          
          {item.type === 'image' && onCopyImage && (
            <button 
              className="card-action-btn"
              onClick={(e) => {
                e.stopPropagation();
                onCopyImage(item);
              }}
              title="Copy Image to Clipboard"
            >
              <Copy size={16} />
            </button>
          )}

          {item.type !== 'link' ? (
            <button 
              className="card-action-btn"
              onClick={handleDownloadClick}
              title={isDownloading ? "Downloading file..." : "Download File"}
              disabled={isDownloading}
            >
              {isDownloading ? <Loader2 size={16} className="spin-icon" /> : <Download size={16} />}
            </button>
          ) : (
            <a 
              href={item.url} 
              target="_blank" 
              rel="noopener noreferrer" 
              className="card-action-btn"
              onClick={(e) => e.stopPropagation()}
              title="Open Link"
            >
              <ExternalLink size={16} />
            </a>
          )}

          {onShare && (
            <button 
              className="card-action-btn"
              onClick={(e) => {
                e.stopPropagation();
                onShare(item);
              }}
              title="Share Document"
            >
              <Share2 size={16} />
            </button>
          )}

          {onRename && (
            <button 
              className="card-action-btn"
              onClick={(e) => {
                e.stopPropagation();
                onRename(item.id, false, item.name);
              }}
              title="Rename File"
            >
              <Edit3 size={16} />
            </button>
          )}

          <button 
            className="card-action-btn" 
            onClick={(e) => {
              e.stopPropagation();
              onDelete(item.id, false);
            }}
            title="Delete File"
          >
            <Trash2 size={16} />
          </button>
        </div>
      </div>

      <div className="card-info">
        <span className="card-name" title={item.name}>{item.name}</span>
        
        {/* Render interactive Image/Video/Link previews */}
        {item.type === 'image' && (
          <div className="card-preview">
            <img src={`${API_BASE_URL}/api/documents/${item.id}/download`} alt={item.name} loading="lazy" />
          </div>
        )}

        {item.type === 'link' && item.thumbnail_url && (
          <div className="card-preview">
            <img src={item.thumbnail_url} alt={item.name} loading="lazy" />
          </div>
        )}

        {item.type === 'video' && (
          <div className="card-preview" style={{ background: '#000' }}>
            <VideoIcon size={32} color="var(--text-muted)" />
          </div>
        )}

        {item.type === 'pdf' && (
          <div className="card-preview">
            <FileText size={32} color="var(--danger)" />
          </div>
        )}

        {isTextOrMd && (
          <div className="card-preview card-preview-text">
            {fileCategory === 'markdown' && item.extracted_text?.trim() ? (
              <CardMarkdownExcerpt source={item.extracted_text} />
            ) : (
              <div className="card-text-preview">
                {item.extracted_text ? item.extracted_text.trim() : (item.description ? item.description.trim() : 'Empty note')}
              </div>
            )}
          </div>
        )}

        <div className="card-meta" style={{ marginTop: '4px' }}>
          <span>{fileCategory.toUpperCase()}</span>
          {item.size !== null && (
            <>
              <span className="card-meta-dot"></span>
              <span>{formatSize(item.size)}</span>
            </>
          )}
          <span className="card-meta-dot"></span>
          <span>{formatDate(item.created_at)}</span>
        </div>
      </div>
    </div>
  );
};
