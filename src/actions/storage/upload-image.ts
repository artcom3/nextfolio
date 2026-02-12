"use server";

import { revalidatePath } from "next/cache";
import prisma from "@/lib/prisma";
import { auth } from "@/auth";
import { writeFile, mkdir } from "fs/promises";
import path from "path";

interface UploadImageResult {
  success: boolean;
  url?: string;
  error?: string;
}

/**
 * Upload an image to the local public folder
 * @param file - The file to upload
 * @param folder - Optional folder path within public/uploads
 * @param fileName - Optional custom file name (will generate unique name if not provided)
 */
export async function uploadImage(
  file: File,
  bucket: string = "images", // Keep for backwards compatibility, but not used
  folder?: string,
  fileName?: string
): Promise<UploadImageResult> {
  try {
    // Generate unique filename if not provided
    const timestamp = Date.now();
    const randomId = Math.random().toString(36).substring(2, 15);
    const fileExtension = file.name.split('.').pop();
    const finalFileName = fileName || `${timestamp}_${randomId}.${fileExtension}`;
    
    // Create the upload directory path
    const uploadDir = folder 
      ? path.join(process.cwd(), 'public', 'uploads', folder)
      : path.join(process.cwd(), 'public', 'uploads');
    
    // Ensure the directory exists
    await mkdir(uploadDir, { recursive: true });
    
    // Full file path
    const filePath = path.join(uploadDir, finalFileName);
    
    // Convert File to Buffer and write
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    await writeFile(filePath, buffer);

    // Generate the public URL (relative to public folder)
    const publicUrl = folder 
      ? `/uploads/${folder}/${finalFileName}`
      : `/uploads/${finalFileName}`;

    return {
      success: true,
      url: publicUrl
    };

  } catch (error) {
    console.error('Upload error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred'
    };
  }
}

/**
 * Upload profile image and update user profile
 * @param file - The profile image file
 * @param userId - The user ID
 */
export async function uploadProfileImage(
  file: File,
  userId: string
): Promise<UploadImageResult> {
  try {
    // Verify user session
    const session = await auth();
    if (!session?.user?.id || session.user.id !== userId) {
      return {
        success: false,
        error: 'Unauthorized'
      };
    }

    // Get current profile to check for existing image
    const currentProfile = await prisma.profile.findUnique({
      where: { userId },
      select: { profilePicture: true }
    });

    // Upload new image
    const uploadResult = await uploadImage(file, 'images', 'profiles');
    
    if (!uploadResult.success || !uploadResult.url) {
      return uploadResult;
    }

    // Update profile with new image URL using Prisma
    await prisma.profile.upsert({
      where: { userId },
      update: {
        profilePicture: uploadResult.url
      },
      create: {
        userId,
        fullName: session.user.name || 'User', // Required field
        profilePicture: uploadResult.url
      }
    });

    // Delete old image if it exists and is a local file
    if (currentProfile?.profilePicture && currentProfile.profilePicture.startsWith('/uploads/')) {
      try {
        const { unlink } = await import('fs/promises');
        const oldPath = path.join(process.cwd(), 'public', currentProfile.profilePicture);
        await unlink(oldPath);
      } catch (deleteError) {
        console.warn('Could not delete old profile image:', deleteError);
      }
    }

    revalidatePath('/dashboard/profile');
    revalidatePath('/portfolio/[slug]', 'page');

    return {
      success: true,
      url: uploadResult.url
    };

  } catch (error) {
    console.error('Profile image upload error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred'
    };
  }
}

/**
 * Upload project image
 * @param file - The project image file
 * @param projectId - The project ID
 * @param caption - Optional image caption
 */
export async function uploadProjectImage(
  file: File,
  projectId: number,
  caption?: string
): Promise<UploadImageResult> {
  try {
    // Verify user session and project ownership
    const session = await auth();
    if (!session?.user?.id) {
      return {
        success: false,
        error: 'Unauthorized'
      };
    }

    // Verify project exists and belongs to user
    const project = await prisma.project.findFirst({
      where: {
        id: projectId,
        userId: session.user.id
      }
    });

    if (!project) {
      return {
        success: false,
        error: 'Project not found or access denied'
      };
    }

    // Upload image
    const uploadResult = await uploadImage(file, 'images', 'projects');
    
    if (!uploadResult.success || !uploadResult.url) {
      return uploadResult;
    }

    // Save image record to database using Prisma
    await prisma.image.create({
      data: {
        projectId,
        url: uploadResult.url,
        caption: caption || null
      }
    });

    revalidatePath('/dashboard/projects');
    revalidatePath('/portfolio/[slug]', 'page');

    return {
      success: true,
      url: uploadResult.url
    };

  } catch (error) {
    console.error('Project image upload error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred'
    };
  }
}
