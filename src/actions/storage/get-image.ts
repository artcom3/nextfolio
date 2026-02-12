"use server";

import prisma from "@/lib/prisma";
import { access } from "fs/promises";
import path from "path";
import { constants } from "fs";

interface GetImageResult {
  success: boolean;
  url?: string;
  error?: string;
}

/**
 * Get a signed URL for an image (for local storage, just returns the URL)
 * @param filePath - The file path in storage
 * @param bucket - The storage bucket name (not used for local storage)
 * @param expiresIn - Expiration time in seconds (not used for local storage)
 */
export async function getSignedImageUrl(
  filePath: string,
  bucket: string = "images",
  expiresIn: number = 3600
): Promise<GetImageResult> {
  try {
    // For local storage, we just return the public URL
    const publicUrl = filePath.startsWith('/uploads/') 
      ? filePath 
      : `/uploads/${filePath}`;

    return {
      success: true,
      url: publicUrl
    };

  } catch (error) {
    console.error('Get signed URL error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred'
    };
  }
}

/**
 * Get public URL for an image
 * @param filePath - The file path in storage
 * @param bucket - The storage bucket name (not used for local storage)
 */
export async function getPublicImageUrl(
  filePath: string,
  bucket: string = "images"
): Promise<GetImageResult> {
  try {
    const publicUrl = filePath.startsWith('/uploads/') 
      ? filePath 
      : `/uploads/${filePath}`;

    return {
      success: true,
      url: publicUrl
    };

  } catch (error) {
    console.error('Get public URL error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred'
    };
  }
}

/**
 * Get profile image URL for a user
 * @param userId - The user ID
 */
export async function getProfileImageUrl(userId: string): Promise<GetImageResult> {
  try {
    // Get profile image using Prisma
    const profile = await prisma.profile.findUnique({
      where: { userId },
      select: { profilePicture: true }
    });

    if (!profile?.profilePicture) {
      return {
        success: false,
        error: 'No profile image found'
      };
    }

    return {
      success: true,
      url: profile.profilePicture
    };

  } catch (error) {
    console.error('Get profile image error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred'
    };
  }
}

/**
 * Get all images for a project
 * @param projectId - The project ID
 */
export async function getProjectImages(projectId: number) {
  try {
    // Get project images using Prisma
    const images = await prisma.image.findMany({
      where: { projectId },
      orderBy: { createdAt: 'asc' }
    });

    return images;

  } catch (error) {
    console.error('Get project images error:', error);
    throw error;
  }
}

/**
 * Check if a file exists in local storage
 * @param filePath - The file path (e.g., /uploads/profiles/image.jpg)
 * @param bucket - The storage bucket name (not used for local storage)
 */
export async function checkImageExists(
  filePath: string,
  bucket: string = "images"
): Promise<boolean> {
  try {
    const fullPath = filePath.startsWith('/uploads/')
      ? path.join(process.cwd(), 'public', filePath)
      : path.join(process.cwd(), 'public', 'uploads', filePath);

    await access(fullPath, constants.F_OK);
    return true;

  } catch (error) {
    return false;
  }
}
